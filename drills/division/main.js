import { startMathDrillApp, randInt } from '../shared/math-drill.js';

startMathDrillApp({
  // Separate key so division bests don't collide with multiplication
  storagePrefix: 'divDrill_best_',
  makeProblem(maxFactor, focus) {
    const divisor = focus > 0 ? focus : randInt(maxFactor);
    const quotient = randInt(maxFactor);
    // Build the dividend from the times tables so every answer is a whole number
    const dividend = divisor * quotient;
    return { question: `${dividend} ÷ ${divisor}`, answer: quotient };
  },
});
