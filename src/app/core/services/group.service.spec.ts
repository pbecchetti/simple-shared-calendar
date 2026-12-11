import { GroupService, isGroupAdmin, toGroup } from './group.service';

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
