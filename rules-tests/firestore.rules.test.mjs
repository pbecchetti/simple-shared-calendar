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
  query,
  setDoc,
  where,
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

describe('validation des profils', () => {
  const withEmail = (uid, email) => env.authenticatedContext(uid, { email }).firestore();

  it("l'e-mail est celui du compte connecté", async () => {
    const db = withEmail('alice', 'alice@example.com');
    await assertSucceeds(
      setDoc(doc(db, 'users/alice'), { email: 'alice@example.com' }, { merge: true }),
    );
    await assertFails(
      setDoc(doc(db, 'users/alice'), { email: 'bob@example.com' }, { merge: true }),
    );
  });

  it('la photo vient de Google ou Facebook uniquement', async () => {
    const db = as('alice');
    const set = (photoURL) => setDoc(doc(db, 'users/alice'), { photoURL }, { merge: true });
    await assertSucceeds(set('https://lh3.googleusercontent.com/a/abc=s256-c'));
    await assertSucceeds(set('https://graph.facebook.com/123/picture?type=large'));
    await assertSucceeds(set(null));
    await assertFails(set('https://tracker.example.com/pixel.png'));
    await assertFails(set('https://evil.com/x.googleusercontent.com/a'));
    await assertFails(set('javascript:alert(1)'));
  });

  it('le nom est limité à 100 caractères', async () => {
    const db = as('alice');
    await assertSucceeds(
      setDoc(doc(db, 'users/alice'), { name: 'A'.repeat(100) }, { merge: true }),
    );
    await assertFails(setDoc(doc(db, 'users/alice'), { name: 'A'.repeat(101) }, { merge: true }));
  });

  it('aucun champ inconnu ne peut être ajouté', async () => {
    await assertFails(setDoc(doc(as('alice'), 'users/alice'), { role: 'admin' }, { merge: true }));
  });

  it('une première connexion crée le profil', async () => {
    const db = withEmail('carol', 'carol@example.com');
    await assertSucceeds(
      setDoc(doc(db, 'users/carol'), {
        name: 'Carol',
        email: 'carol@example.com',
        photoURL: null,
        photoHidden: false,
      }),
    );
  });
});

describe('validation des groupes', () => {
  const update = (data) => setDoc(doc(as('alice'), 'groups/g1'), data, { merge: true });

  it('un admin modifie les réglages dans les limites', async () => {
    await assertSucceeds(
      update({ name: 'Nouveau nom', unavailabilityThreshold: 3, banner: 'sport' }),
    );
  });

  it('refuse un nom vide ou trop long, un seuil hors limites, un champ inconnu', async () => {
    await assertFails(update({ name: '' }));
    await assertFails(update({ name: 'G'.repeat(101) }));
    await assertFails(update({ unavailabilityThreshold: 0 }));
    await assertFails(update({ unavailabilityThreshold: 'beaucoup' }));
    await assertFails(update({ secret: true }));
  });
});

describe('validation des indisponibilités', () => {
  const create = (db, id, data) => setDoc(doc(db, `groups/g1/unavailabilities/${id}`), data);

  it('un membre marque un jour, au bon format', async () => {
    await assertSucceeds(
      create(as('bob'), '2027-03-14_bob', { userId: 'bob', dateStr: '2027-03-14' }),
    );
  });

  it('refuse un mauvais identifiant, une date invalide ou un champ en trop', async () => {
    const db = as('bob');
    await assertFails(create(db, 'nimportequoi', { userId: 'bob', dateStr: '2027-03-14' }));
    await assertFails(create(db, 'demain_bob', { userId: 'bob', dateStr: 'demain' }));
    await assertFails(
      create(db, '2027-03-14_bob', {
        userId: 'bob',
        dateStr: '2027-03-14',
        note: 'x'.repeat(5000),
      }),
    );
  });

  it("refuse de marquer un jour pour quelqu'un d'autre ou hors de ses groupes", async () => {
    await assertFails(
      create(as('bob'), '2027-03-14_alice', { userId: 'alice', dateStr: '2027-03-14' }),
    );
    await assertFails(
      create(as('eve'), '2027-03-14_eve', { userId: 'eve', dateStr: '2027-03-14' }),
    );
  });
});

describe('corrections de la revue de code', () => {
  it("quitter avec arrayRemove fonctionne même si quelqu'un a rejoint entre-temps", async () => {
    await env.withSecurityRulesDisabled((c) =>
      setDoc(
        doc(c.firestore(), 'groups/g1'),
        { memberIds: ['alice', 'bob', 'carol'] },
        { merge: true },
      ),
    );
    const db = as('bob');
    const batch = writeBatch(db);
    batch.update(doc(db, 'groups/g1'), { memberIds: arrayRemove('bob') });
    batch.delete(doc(db, 'groups/g1/joins/bob'));
    await assertSucceeds(batch.commit());
  });

  it('un ancien membre lit et efface ses propres indisponibilités, pas celles des autres', async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      await setDoc(doc(db, 'groups/g1/unavailabilities/2027-01-05_bob'), {
        userId: 'bob',
        dateStr: '2027-01-05',
      });
      await setDoc(doc(db, 'groups/g1/unavailabilities/2027-01-05_alice'), {
        userId: 'alice',
        dateStr: '2027-01-05',
      });
      await setDoc(doc(db, 'groups/g1'), { memberIds: ['alice'] }, { merge: true });
    });
    const db = as('bob');
    const own = query(collection(db, 'groups/g1/unavailabilities'), where('userId', '==', 'bob'));
    await assertSucceeds(getDocs(own));
    await assertSucceeds(deleteDoc(doc(db, 'groups/g1/unavailabilities/2027-01-05_bob')));
    await assertFails(getDocs(collection(db, 'groups/g1/unavailabilities')));
    await assertFails(deleteDoc(doc(db, 'groups/g1/unavailabilities/2027-01-05_alice')));
  });

  it('impossible de rejoindre un groupe de 500 membres', async () => {
    const members = Array.from({ length: 500 }, (_, i) => `m${i}`);
    await env.withSecurityRulesDisabled((c) =>
      setDoc(
        doc(c.firestore(), 'groups/g1'),
        { memberIds: members, adminIds: ['m0'] },
        { merge: true },
      ),
    );
    await assertFails(join(as('eve'), 'eve', 'g1', 'ABC123'));
  });

  it("nouveau code quand l'ancien appartient à un autre groupe : on ne supprime pas l'ancien", async () => {
    await env.withSecurityRulesDisabled((c) =>
      setDoc(doc(c.firestore(), 'joinCodes/ABC123'), { groupId: 'autre' }),
    );
    const db = as('alice');
    const withDelete = writeBatch(db);
    withDelete.update(doc(db, 'groups/g1'), { joinCode: 'NEW555' });
    withDelete.set(doc(db, 'joinCodes/NEW555'), { groupId: 'g1' });
    withDelete.delete(doc(db, 'joinCodes/ABC123'));
    await assertFails(withDelete.commit());

    const withoutDelete = writeBatch(db);
    withoutDelete.update(doc(db, 'groups/g1'), { joinCode: 'NEW555' });
    withoutDelete.set(doc(db, 'joinCodes/NEW555'), { groupId: 'g1' });
    await assertSucceeds(withoutDelete.commit());
  });
});
