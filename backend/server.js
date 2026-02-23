const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3001;

const DATA_DIR = path.join(__dirname, 'data');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const SCORES_FILE = path.join(DATA_DIR, 'scores.json');

const DEFAULT_SETTINGS = {
  volume: 0.8,
  musicVolume: 0.4,
  sfxVolume: 1.0,
  hapticEnabled: true,
  hapticIntensity: 1.0,
  soundSpeed: 1.0,
  proximityWarningDistance: 300,
  language: 'es'
};

function readJSON(filePath, defaultValue) {
  try {
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2));
      return defaultValue;
    }
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return defaultValue;
  }
}

function writeJSON(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// Settings endpoints
app.get('/api/settings', (req, res) => {
  const settings = readJSON(SETTINGS_FILE, DEFAULT_SETTINGS);
  res.json(settings);
});

app.post('/api/settings', (req, res) => {
  const current = readJSON(SETTINGS_FILE, DEFAULT_SETTINGS);
  const updated = { ...current, ...req.body };
  writeJSON(SETTINGS_FILE, updated);
  res.json({ success: true, settings: updated });
});

app.delete('/api/settings', (req, res) => {
  writeJSON(SETTINGS_FILE, DEFAULT_SETTINGS);
  res.json({ success: true, settings: DEFAULT_SETTINGS });
});

// Scores endpoints
app.get('/api/scores', (req, res) => {
  const scores = readJSON(SCORES_FILE, { highScores: [] });
  res.json(scores);
});

app.post('/api/scores', (req, res) => {
  const { score, level, playerName } = req.body;
  if (typeof score !== 'number') {
    return res.status(400).json({ error: 'score must be a number' });
  }
  const data = readJSON(SCORES_FILE, { highScores: [] });
  data.highScores.push({
    score,
    level: level || 1,
    playerName: playerName || 'Jugador',
    date: new Date().toISOString()
  });
  data.highScores.sort((a, b) => b.score - a.score);
  data.highScores = data.highScores.slice(0, 10);
  writeJSON(SCORES_FILE, data);
  res.json({ success: true, position: data.highScores.findIndex(s => s.score === score) + 1 });
});

app.delete('/api/scores', (req, res) => {
  writeJSON(SCORES_FILE, { highScores: [] });
  res.json({ success: true });
});

// Levels config
app.get('/api/levels', (req, res) => {
  const levels = [
    {
      id: 1, name: 'Nivel 1 - Glaciar',
      speed: 3, obstacleFrequency: 0.008, enemyFrequency: 0,
      platformGap: { min: 150, max: 250 }, platformHeight: { min: 1, max: 2 },
      collectibleFrequency: 0.015, theme: 'glacier'
    },
    {
      id: 2, name: 'Nivel 2 - Tundra',
      speed: 4, obstacleFrequency: 0.012, enemyFrequency: 0.003,
      platformGap: { min: 180, max: 300 }, platformHeight: { min: 1, max: 3 },
      collectibleFrequency: 0.012, theme: 'tundra'
    },
    {
      id: 3, name: 'Nivel 3 - Tormenta',
      speed: 5, obstacleFrequency: 0.016, enemyFrequency: 0.006,
      platformGap: { min: 200, max: 350 }, platformHeight: { min: 1, max: 3 },
      collectibleFrequency: 0.010, theme: 'storm'
    },
    {
      id: 4, name: 'Nivel 4 - Abismo',
      speed: 6, obstacleFrequency: 0.020, enemyFrequency: 0.010,
      platformGap: { min: 220, max: 400 }, platformHeight: { min: 2, max: 4 },
      collectibleFrequency: 0.008, theme: 'abyss'
    },
    {
      id: 5, name: 'Nivel 5 - Cima',
      speed: 7, obstacleFrequency: 0.025, enemyFrequency: 0.015,
      platformGap: { min: 250, max: 450 }, platformHeight: { min: 2, max: 4 },
      collectibleFrequency: 0.007, theme: 'peak'
    }
  ];
  res.json(levels);
});

app.listen(PORT, () => {
  console.log(`Penguin Jump Backend corriendo en http://localhost:${PORT}`);
});
