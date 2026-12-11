/** Names and roles as they appear in the end credits of the project video (from 2:06). Roles are translated in the `team` namespace. */
export const PEOPLE = [
  { id: 'korkem', name: 'Амантай Көркем', latin: 'Amantai Korkem', color: '#ffd23f' },
  { id: 'madina', name: 'Төлендіқызы Мадина', latin: 'Tolendikyzy Madina', color: '#3ad0ff' },
  { id: 'mansur', name: 'Бейбіт Мансұр', latin: 'Beibit Mansur', color: '#4ade80' },
  { id: 'nurzhan', name: 'Мырзабек Нұржан', latin: 'Myrzabek Nurzhan', color: '#ff7a1a' },
] as const;

export type PersonId = (typeof PEOPLE)[number]['id'];
