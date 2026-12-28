import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DUNGEON_PHASES,
  TOTAL_DECK_CARDS,
  calculateTensionLevel,
  calculateTensionTier,
  createBackgroundMusic,
  getStepIntervalMs,
} from '../src/audio/backgroundMusic.js';

describe('dungeon music tension scaling', () => {
  it('shouldIncreaseTensionMonotonically_whenRemainingCardsDecrease', () => {
    // Given
    const fullDeck = TOTAL_DECK_CARDS;
    const midDeck = 22;
    const nearEnd = 4;
    const emptyDeck = 0;

    // When
    const fullTension = calculateTensionLevel(fullDeck);
    const midTension = calculateTensionLevel(midDeck);
    const nearEndTension = calculateTensionLevel(nearEnd);
    const emptyTension = calculateTensionLevel(emptyDeck);

    // Then
    assert.equal(fullTension, 0);
    assert.equal(midTension, 0.5);
    assert.ok(nearEndTension > midTension);
    assert.equal(emptyTension, 1);
  });

  it('shouldClampOutOfRangeCardCounts_whenCalculatingTension', () => {
    // Given
    const aboveMax = 60;
    const belowZero = -5;

    // When
    const highInput = calculateTensionLevel(aboveMax);
    const lowInput = calculateTensionLevel(belowZero);

    // Then
    assert.equal(highInput, 0);
    assert.equal(lowInput, 1);
  });

  it('shouldMapTensionValuesToExpectedDungeonPhases_whenEvaluatingThresholds', () => {
    // Given
    const samples = [0, 0.25, 0.5, 0.78, 1];

    // When
    const tiers = samples.map((sample) => calculateTensionTier(sample));

    // Then
    assert.deepEqual(tiers, ['calm', 'rising', 'tense', 'climax', 'climax']);
    assert.ok(DUNGEON_PHASES.calm.name);
    assert.ok(DUNGEON_PHASES.climax.name);
  });
});

describe('dungeon music tempo and fallback', () => {
  it('shouldShortenStepInterval_whenTensionIncreases', () => {
    // Given
    const calmTension = 0;
    const tenseTension = 0.6;
    const climaxTension = 1;

    // When
    const calmMs = getStepIntervalMs(calmTension);
    const tenseMs = getStepIntervalMs(tenseTension);
    const climaxMs = getStepIntervalMs(climaxTension);

    // Then
    assert.ok(tenseMs < calmMs);
    assert.ok(climaxMs < tenseMs);
  });

  it('shouldDegradeGracefullyAndUpdatePhase_whenAudioContextIsUnavailable', () => {
    // Given
    const music = createBackgroundMusic();

    // When
    const unlocked = music.unlock();
    const progress = music.setProgress(6);
    music.setMuted(true);
    const status = music.getStatus();

    // Then
    assert.equal(unlocked, false);
    assert.equal(progress.tier, 'climax');
    assert.equal(status.phase, 'climax');
    assert.equal(status.name, DUNGEON_PHASES.climax.name);
    assert.equal(status.playing, false);
  });
});
