import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeUploadWindows,
  computeChannelHealthScore,
  detectMetadataRepetition,
  extractYouTubeChannelLookup,
  formatCompactNumber,
} from './analyticsLogic';

test('formatCompactNumber formats K, M, B cleanly', () => {
  assert.equal(formatCompactNumber(842), '842');
  assert.equal(formatCompactNumber(14500), '14.5K');
  assert.equal(formatCompactNumber(2400000), '2.4M');
  assert.equal(formatCompactNumber(1200000000), '1.2B');
});

test('computeChannelHealthScore produces bounded 0-100 score', () => {
  const strong = computeChannelHealthScore({
    avgCtr: 8,
    avgRetention: 55,
    uploadsLast30Days: 8,
    avgEngagementRate: 5,
  });
  assert.equal(strong, 100);

  const moderate = computeChannelHealthScore({
    avgCtr: 4,
    avgRetention: 27.5,
    uploadsLast30Days: 4,
    avgEngagementRate: 2.5,
  });
  assert.equal(moderate, 50);
});

test('extractYouTubeChannelLookup parses IDs, handles, and URLs', () => {
  assert.deepEqual(extractYouTubeChannelLookup('UC_x5XG1OV2P6uZZ5FSM9Ttw'), {
    type: 'id',
    value: 'UC_x5XG1OV2P6uZZ5FSM9Ttw',
  });
  assert.deepEqual(extractYouTubeChannelLookup('https://www.youtube.com/@mkbhd'), {
    type: 'handle',
    value: '@mkbhd',
  });
  assert.deepEqual(
    extractYouTubeChannelLookup('https://youtube.com/channel/UC_x5XG1OV2P6uZZ5FSM9Ttw'),
    {
      type: 'id',
      value: 'UC_x5XG1OV2P6uZZ5FSM9Ttw',
    },
  );
  assert.deepEqual(extractYouTubeChannelLookup('https://evil.com/@test'), {
    type: 'invalid',
    value: '',
  });
});

test('analyzeUploadWindows ranks higher-performing publish windows first', () => {
  const result = analyzeUploadWindows(
    [
      {
        id: '1',
        title: 'Tuesday Upload',
        publishedAt: '2026-11-10T15:00:00Z',
        views: 42000,
        likes: 1800,
        comments: 140,
      },
      {
        id: '2',
        title: 'Tuesday Upload 2',
        publishedAt: '2026-11-17T16:00:00Z',
        views: 38000,
        likes: 1600,
        comments: 120,
      },
      {
        id: '3',
        title: 'Sunday Upload',
        publishedAt: '2026-11-15T06:00:00Z',
        views: 9000,
        likes: 300,
        comments: 20,
      },
    ],
    'UTC',
  );
  assert.equal(result.recommendations[0]?.dayOfWeek, 'Tuesday');
  assert.equal(result.recommendations[0]?.confidence, 'moderate');
  assert.ok(result.limitationNote.includes('3 published videos'));
});

test('detectMetadataRepetition flags repetitive titles and description leads', () => {
  const repeatedDesc =
    'In this video we test the newest smartphone camera sensors side by side in low light.';
  const res = detectMetadataRepetition([
    {
      id: '1',
      title: 'Best AI Camera Settings Guide 2026',
      description: repeatedDesc,
      publishedAt: '2026-11-01T12:00:00Z',
      views: 1000,
      likes: 50,
      comments: 4,
    },
    {
      id: '2',
      title: 'Best AI Camera Settings Guide Tutorial 2026',
      description: repeatedDesc,
      publishedAt: '2026-11-05T12:00:00Z',
      views: 1200,
      likes: 60,
      comments: 5,
    },
  ]);
  assert.equal(res.duplicateTitlePairs, 1);
  assert.equal(res.repeatedDescriptionLeadCount, 1);
  assert.ok(res.riskSignals.length >= 2);
});
