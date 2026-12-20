// Security rules tests, run against the Firestore emulator: npm run test:rules
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
} from 'firebase/firestore';

let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-simple-shared-calendar',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

after(async () => {
  await env?.cleanup();
});

// g1: alice (admin) and bob (member), code ABC123.
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users/alice'), { name: 'Alice', email: 'alice@example.com' });
    await setDoc(doc(db, 'users/bob'), { name: 'Bob', email: 'bob@example.com' });
    await setDoc(doc(db, 'groups/g1'), {
      name: 'Groupe',
      memberIds: ['alice', 'bob'],
      adminIds: ['alice'],
      joinCode: 'ABC123',
      unavailabilityThreshold: 1,
    });
    await setDoc(doc(db, 'joinCodes/ABC123'), { groupId: 'g1' });
    await setDoc(doc(db, 'groups/g1/joins/bob'), { code: 'ABC123' });
  });
});

const as = (uid) => env.authenticatedContext(uid).firestore();

/** What the app does to join: the joins document and the new member, in one batch. */
function join(db, uid, groupId, code) {
  const batch = writeBatch(db);
  batch.set(doc(db, `groups/${groupId}/joins/${uid}`), { code });
  batch.update(doc(db, `groups/${groupId}`), { memberIds: arrayUnion(uid) });
  return batch.commit();
}

describe('profils', () => {
  it('ne peuvent pas être listés', async () => {
    await assertFails(getDocs(collection(as('eve'), 'users')));
  });

  it('se lisent un par un quand on est connecté', async () => {
    await assertSucceeds(getDoc(doc(as('bob'), 'users/alice')));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'users/alice')));
  });

  it('ne sont modifiables que par leur propriétaire', async () => {
    await assertSucceeds(setDoc(doc(as('alice'), 'users/alice'), { name: 'A' }, { merge: true }));
    await assertFails(setDoc(doc(as('eve'), 'users/alice'), { name: 'X' }, { merge: true }));
  });
});

describe('groupes', () => {
  it('ne peuvent pas être listés', async () => {
    await assertFails(getDocs(collection(as('eve'), 'groups')));
    await assertFails(getDocs(collection(as('bob'), 'groups')));
  });

  it('ne sont lisibles que par leurs membres', async () => {
    await assertSucceeds(getDoc(doc(as('bob'), 'groups/g1')));
    await assertFails(getDoc(doc(as('eve'), 'groups/g1')));
  });

  it("un groupe supprimé ne se lit plus (refus, pas d'erreur de l'appli)", async () => {
    await assertFails(getDoc(doc(as('bob'), 'groups/inconnu')));
  });
});

describe("codes d'invitation", () => {
  it('se consultent seulement si on connaît le code', async () => {
    await assertSucceeds(getDoc(doc(as('eve'), 'joinCodes/ABC123')));
    await assertFails(getDocs(collection(as('eve'), 'joinCodes')));
  });

  it('ne peuvent pas être détournés vers un autre groupe', async () => {
    await assertFails(setDoc(doc(as('eve'), 'joinCodes/ABC123'), { groupId: 'g-eve' }));
  });

  it('ne sont créés que par un admin du groupe, avec le code du groupe', async () => {
    await assertFails(setDoc(doc(as('bob'), 'joinCodes/ZZZ999'), { groupId: 'g1' }));
    // ZZZ999 is not g1's current code.
    await assertFails(setDoc(doc(as('alice'), 'joinCodes/ZZZ999'), { groupId: 'g1' }));
  });

  it('migration : un admin enregistre le code actuel de son groupe', async () => {
    await env.withSecurityRulesDisabled((c) => deleteDoc(doc(c.firestore(), 'joinCodes/ABC123')));
    await assertFails(setDoc(doc(as('bob'), 'joinCodes/ABC123'), { groupId: 'g1' }));
    await assertSucceeds(setDoc(doc(as('alice'), 'joinCodes/ABC123'), { groupId: 'g1' }));
  });

  it('création de groupe : le groupe et son code en un seul envoi', async () => {
    const db = as('alice');
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups/g2'), {
      name: 'Nouveau',
      memberIds: ['alice'],
      adminIds: ['alice'],
      joinCode: 'NEW222',
      unavailabilityThreshold: 1,
    });
    batch.set(doc(db, 'joinCodes/NEW222'), { groupId: 'g2' });
    await assertSucceeds(batch.commit());
  });

  it('nouveau code : seul un admin le remplace, et il ne peut pas prendre un code existant', async () => {
    const regenerate = (db, code) => {
      const batch = writeBatch(db);
      batch.update(doc(db, 'groups/g1'), { joinCode: code });
      batch.set(doc(db, `joinCodes/${code}`), { groupId: 'g1' });
      batch.delete(doc(db, 'joinCodes/ABC123'));
      return batch.commit();
    };
    await env.withSecurityRulesDisabled((c) =>
      setDoc(doc(c.firestore(), 'joinCodes/TAKEN1'), { groupId: 'autre' }),
    );
    await assertFails(regenerate(as('bob'), 'NEW333'));
    await assertFails(regenerate(as('alice'), 'TAKEN1'));
    await assertSucceeds(regenerate(as('alice'), 'NEW333'));
  });
});

describe('rejoindre un groupe', () => {
  it('fonctionne avec le bon code', async () => {
    await assertSucceeds(join(as('eve'), 'eve', 'g1', 'ABC123'));
  });

  it('est refusé avec un mauvais code', async () => {
    await assertFails(join(as('eve'), 'eve', 'g1', 'WRONG1'));
  });

  it("est refusé sans code, même en connaissant l'identifiant du groupe", async () => {
    const db = as('eve');
    await assertFails(
      setDoc(doc(db, 'groups/g1'), { memberIds: arrayUnion('eve') }, { merge: true }),
    );
  });

  it('est refusé avec un ancien code, même si sa fiche de code est restée', async () => {
    await env.withSecurityRulesDisabled((c) =>
      setDoc(doc(c.firestore(), 'groups/g1'), { joinCode: 'NEW444' }, { merge: true }),
    );
    await assertFails(join(as('eve'), 'eve', 'g1', 'ABC123'));
    await assertSucceeds(join(as('eve'), 'eve', 'g1', 'NEW444'));
  });

  it("ne permet pas d'ajouter quelqu'un d'autre", async () => {
    const db = as('eve');
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups/g1/joins/eve'), { code: 'ABC123' });
    batch.update(doc(db, 'groups/g1'), { memberIds: arrayUnion('eve', 'mallory') });
    await assertFails(batch.commit());
  });
});

describe('quitter, retirer, supprimer', () => {
  it('un membre quitte le groupe et efface sa fiche de code', async () => {
    const db = as('bob');
    const batch = writeBatch(db);
    batch.update(doc(db, 'groups/g1'), { memberIds: arrayRemove('bob') });
    batch.delete(doc(db, 'groups/g1/joins/bob'));
    await assertSucceeds(batch.commit());
  });

  it('un admin retire un membre', async () => {
    const db = as('alice');
    const batch = writeBatch(db);
    batch.update(doc(db, 'groups/g1'), { memberIds: ['alice'], adminIds: ['alice'] });
    batch.delete(doc(db, 'groups/g1/joins/bob'));
    await assertSucceeds(batch.commit());
  });

  it("seul un admin liste les fiches de code d'un groupe", async () => {
    await assertSucceeds(getDocs(collection(as('alice'), 'groups/g1/joins')));
    await assertFails(getDocs(collection(as('bob'), 'groups/g1/joins')));
  });

  it('un admin supprime le groupe et son code', async () => {
    const db = as('alice');
    await assertSucceeds(deleteDoc(doc(db, 'groups/g1/joins/bob')));
    const batch = writeBatch(db);
    batch.delete(doc(db, 'joinCodes/ABC123'));
    batch.delete(doc(db, 'groups/g1'));
    await assertSucceeds(batch.commit());
  });

  it('un membre simple ne peut pas supprimer le code ni le groupe', async () => {
    await assertFails(deleteDoc(doc(as('bob'), 'joinCodes/ABC123')));
    await assertFails(deleteDoc(doc(as('bob'), 'groups/g1')));
  });
});
