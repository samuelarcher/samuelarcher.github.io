import { startMathDrillApp, randInt } from '../shared/math-drill.js';

startMathDrillApp({
  storagePrefix: 'multDrill_best_',
  makeProblem(maxFactor, focus) {
    let a, b;
    if (focus > 0) {
      a = focus;
      b = randInt(maxFactor);
      // Show the focus number on either side of the ×
      if (Math.random() < 0.5) [a, b] = [b, a];
    } else {
      a = randInt(maxFactor);
      b = randInt(maxFactor);
    }
    return { question: `${a} × ${b}`, answer: a * b };
  },
});
