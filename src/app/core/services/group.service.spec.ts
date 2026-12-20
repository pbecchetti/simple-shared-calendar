import {
  generateJoinCode,
  GroupService,
  groupsNeedingAnotherAdmin,
  isGroupAdmin,
  isValidJoinCode,
  toGroup,
} from './group.service';

describe('join codes', () => {
  it('are 6 capital letters or digits', () => {
    for (let i = 0; i < 50; i++) {
      expect(generateJoinCode()).toMatch(/^[A-Z0-9]{6}$/);
    }
  });

  it('refuse anything that could reach another document path', () => {
    expect(isValidJoinCode('ABC123')).toBe(true);
    expect(isValidJoinCode('')).toBe(false);
    expect(isValidJoinCode('ABC/12')).toBe(false);
    expect(isValidJoinCode('abc123')).toBe(false);
  });
});

describe('groupsNeedingAnotherAdmin', () => {
  const soleAdminWithOthers = toGroup('g1', { memberIds: ['a', 'b'], adminIds: ['a'] });
  const alone = toGroup('g2', { memberIds: ['a'], adminIds: ['a'] });
  const twoAdmins = toGroup('g3', { memberIds: ['a', 'b'], adminIds: ['a', 'b'] });
  const plainMember = toGroup('g4', { memberIds: ['b', 'a'], adminIds: ['b'] });

  it('lists only groups where the user is the last admin among other members', () => {
    const groups = [soleAdminWithOthers, alone, twoAdmins, plainMember];
    expect(groupsNeedingAnotherAdmin(groups, 'a').map((g) => g.id)).toEqual(['g1']);
  });

  it('refuses to leave all groups while one still needs another admin', async () => {
    await expect(new GroupService().leaveAllGroups([soleAdminWithOthers], 'a')).rejects.toThrow(
      'autre admin',
    );
  });
});

describe('toGroup', () => {
  it('keeps the stored admins', () => {
    const group = toGroup('g1', { name: 'Band', memberIds: ['a', 'b'], adminIds: ['b'] });
    expect(group.adminIds).toEqual(['b']);
  });

  it('falls back to the first member when a group has no adminIds', () => {
    const group = toGroup('g1', { name: 'Band', memberIds: ['a', 'b'] });
    expect(group.adminIds).toEqual(['a']);
  });

  it('has no admin when the group has no member', () => {
    expect(toGroup('g1', {}).adminIds).toEqual([]);
  });
});

describe('isGroupAdmin', () => {
  const group = toGroup('g1', { memberIds: ['a', 'b'], adminIds: ['a'] });

  it('is true for an admin', () => {
    expect(isGroupAdmin(group, 'a')).toBe(true);
  });

  it('is false for a plain member', () => {
    expect(isGroupAdmin(group, 'b')).toBe(false);
  });

  it('is false without a user', () => {
    expect(isGroupAdmin(group, undefined)).toBe(false);
  });
});

describe('GroupService admin safeguards', () => {
  const service = new GroupService();
  const group = toGroup('g1', { memberIds: ['a', 'b'], adminIds: ['a'] });

  it('refuses to remove the last admin role', async () => {
    await expect(service.setAdmin(group, 'a', false)).rejects.toThrow('au moins un admin');
  });

  it('refuses to remove the last admin from the group', async () => {
    await expect(service.removeMember(group, 'a')).rejects.toThrow('au moins un admin');
  });

  it('refuses to let the last admin leave', async () => {
    await expect(service.leaveGroup(group, 'a')).rejects.toThrow('dernier admin');
  });

  it('refuses to let a plain member delete the group', async () => {
    await expect(service.deleteGroup(group, 'b')).rejects.toThrow('Seul un admin');
  });
});
