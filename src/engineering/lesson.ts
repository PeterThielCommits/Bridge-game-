/** Classroom helpers: the quiz key and the numbers of the printable worksheet (school g = 9.81 m/s²). */

/** index of the right option of each quiz question (the options themselves live in the i18n file) */
export const QUIZ_OK = [1, 2, 1, 3, 0, 2, 3, 1, 0, 1];

export const G_SCHOOL = 9.81;

/** 25 distinct loads 6…30 kg; the same variant always gives the same numbers */
export const variantMass = (v: number) => 6 + ((v * 7) % 25);

/** Answers to tasks 1–7 of the worksheet, the same chain as the video: F → R → N → M → S → σ, and δ from the FEM slope. */
export function worksheetAnswers(m: number) {
  const F = m * G_SCHOOL;
  const R = F / 4;
  const N = R / Math.sin(Math.PI / 3);
  const M = (F * 0.25) / 4;
  const S = M / (2 * 0.036);
  const sigma = S / 19.36;
  const delta = 0.09 * m;
  return { F, R, N, M, S, sigma, delta };
}
