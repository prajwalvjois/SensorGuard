function positiveEnv(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

class AnomalyDetector {
  constructor() {
    this.windowSize = 60; // readings per sensor
    this.windows = {
      temperature: [],
      humidity: [],
      light: [],
      sound: [],
    };
    this.thresholds = {
      spoof: positiveEnv('ZSCORE_THRESHOLD', 2.5),
      neighborFlat: 0.5, // max neighbor z-score to confirm spoofing
      neighborEvent: 1.0, // min neighbor z-score to confirm real event
    };
    this.stddevFloor = positiveEnv('STDDEV_FLOOR', 1);
    this.deadbands = {
      temperature: positiveEnv('DEADBAND_TEMP_C', 3),
      humidity: positiveEnv('DEADBAND_HUMIDITY_PCT', 8),
      light: positiveEnv('DEADBAND_LIGHT_ADC', 150),
      sound: positiveEnv('DEADBAND_SOUND_ADC', 3000),
    };
    // Correlation history for D3 heatmap
    this.correlationMatrix = null;
    this.readingCount = 0;
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /**
   * Analyze a full set of sensor readings.
   * @param {Object} readings - { temperature: {value}, humidity: {value}, ... }
   * @returns {AnalysisResult}
   */
  analyze(readings) {
    const sensors = Object.keys(this.windows);

    // 1. Feed values into sliding windows
    for (const sensor of sensors) {
      if (readings[sensor]?.value !== undefined) {
        this._addToWindow(sensor, readings[sensor].value);
      }
    }
    this.readingCount++;

    // 2. Compute z-scores (deviations)
    const zScores = {};
    const isAnomaly = {};
    for (const sensor of sensors) {
      zScores[sensor] = this._zScore(sensor);
      isAnomaly[sensor] = zScores[sensor] > this.thresholds.spoof; // Check against threshold
    }

    // Alert on physical anomalies and classify them using neighboring channels.
    const spoofResults = {};
    for (const sensor of sensors) {
      if (!isAnomaly[sensor]) continue;
      
      const neighbors = sensors.filter(s => s !== sensor).map(s => zScores[s]);
      const avgNeighbor = neighbors.reduce((a, b) => a + b, 0) / neighbors.length;

      const isolated = neighbors.every(z => z < this.thresholds.neighborFlat);
      spoofResults[sensor] = {
        verdict: isolated ? 'ISOLATED_DEVIATION' :
          avgNeighbor > this.thresholds.neighborEvent ? 'CORRELATED_DEVIATION' : 'MIXED_DEVIATION',
        isSpoofing: isolated,
        confidence: Math.min(99, 50 + (zScores[sensor] * 10)),
        zScore: zScores[sensor],
        neighborZScore: avgNeighbor,
      };
    }

    // 4. Determine Primary Attack
    const spoofEntries = Object.entries(spoofResults);
    spoofEntries.sort(([, a], [, b]) => b.zScore - a.zScore); // Sort by highest spike
    const primaryAttack = spoofEntries.length > 0
      ? { sensor: spoofEntries[0][0], ...spoofEntries[0][1] }
      : null;

    // 5. Compute Overall Score for UI Severity (0-100)
    const maxZ = Math.max(0, ...Object.values(zScores));
    const anomalyScore = Math.min(100, Math.round((maxZ / 5) * 100));

    if (this.readingCount >= 5 && (!this.correlationMatrix || this.readingCount % 10 === 0)) {
      this.correlationMatrix = this._computeCorrelationMatrix();
    }

    return {
      zScores,
      isAnomaly,
      spoofResults,
      anomalyScore,
      hasAnomaly: primaryAttack !== null,
      primaryAttack,
      correlationMatrix: this.correlationMatrix,
      windowSize: this.windows.temperature.length,
    };
  }

  updateThreshold(key, value) {
    if (!Object.hasOwn(this.thresholds, key) || !Number.isFinite(value) || value <= 0) return false;
    this.thresholds[key] = value;
    return true;
  }

  // ─── Private Helpers ─────────────────────────────────────────────────────────

  _addToWindow(sensor, value) {
    this.windows[sensor].push(value);
    if (this.windows[sensor].length > this.windowSize) {
      this.windows[sensor].shift();
    }
  }

  _stats(arr) {
    if (arr.length < 2) return { mean: arr[0] || 0, std: this.stddevFloor };
    const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
    const variance = arr.reduce((a, b) => a + (b - mean) ** 2, 0) / arr.length;
    
    return { mean, std: Math.max(Math.sqrt(variance), this.stddevFloor) };
  }

  _zScore(sensor) {
    const w = this.windows[sensor];
    if (w.length < 3) return 0;
    
    const { mean, std } = this._stats(w.slice(0, -1)); // exclude current
    const current = w[w.length - 1];
    const absoluteDeviation = Math.abs(current - mean);

    if (absoluteDeviation < this.deadbands[sensor]) return 0;
    return absoluteDeviation / std;
  }

  _pearson(arrA, arrB) {
    const n = Math.min(arrA.length, arrB.length);
    if (n < 5) return 0;
    const a = arrA.slice(-n);
    const b = arrB.slice(-n);
    const meanA = a.reduce((s, v) => s + v, 0) / n;
    const meanB = b.reduce((s, v) => s + v, 0) / n;
    const num = a.reduce((s, v, i) => s + (v - meanA) * (b[i] - meanB), 0);
    const denA = Math.sqrt(a.reduce((s, v) => s + (v - meanA) ** 2, 0));
    const denB = Math.sqrt(b.reduce((s, v) => s + (v - meanB) ** 2, 0));
    return denA && denB ? num / (denA * denB) : 0;
  }

  _computeCorrelationMatrix() {
    const sensors = Object.keys(this.windows);
    const matrix = {};
    for (const s1 of sensors) {
      matrix[s1] = {};
      for (const s2 of sensors) {
        matrix[s1][s2] = s1 === s2 ? 1 : this._pearson(this.windows[s1], this.windows[s2]);
      }
    }
    return matrix;
  }

}

module.exports = new AnomalyDetector();
