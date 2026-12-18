import test from 'node:test';
import assert from 'node:assert/strict';
import { formatTbilisiTime, isPlaceholderUrl } from './time';
import { PORTFOLIO_CONFIG } from '../config/portfolio';
import { AVATAR, DESK, MACBOOK } from '../scene/dimensions';
import {
  easeInOutCubic,
  easeOutCubic,
  evalQuadBezier,
  getMacBookScreenFrame,
  getNotepadZoomPose,
  getResponsiveHeroPose,
  getScreenZoomPose,
  transitionSceneMode,
} from '../scene/cameraMath';
import {
  computeAverageRating,
  formatReviewDate,
  sortReviewsNewestFirst,
  validateReviewDraft,
  type ReviewRecord,
} from './reviewValidation';
import {
  sampleBlinkAmount,
  sampleTypingState,
  solveTwoBoneIK,
} from '../scene/avatarKinematics';
import {
  createHairFuzzShellGeometry,
  createSculptedHeadGeometry,
} from '../scene/avatarHead';

test('MacBook lid opens to exact 110 degrees and screen normal points toward avatar', () => {
  const { center, normal } = getMacBookScreenFrame();
  // Base direction is (0, 0, +1); screen normal rotated +90 deg from lid direction.
  // Lid unit vector = (0, normalZ, -normalY); dot with base (0,0,1) = -normalY = cos(110 deg)
  const expectedCos = Math.cos((MACBOOK.openAngleDeg * Math.PI) / 180);
  assert.ok(Math.abs(-normal[1] - expectedCos) < 1e-6);
  // Normal is unit length and faces +Z and slightly +Y
  const len = Math.hypot(normal[0], normal[1], normal[2]);
  assert.ok(Math.abs(len - 1) < 1e-6);
  assert.ok(normal[2] > 0.9);
  assert.ok(normal[1] > 0.3);
  // Screen center rests cleanly above the desk surface
  assert.ok(center[1] > DESK.topY + 0.1);
});

test('Zoomed screen camera stays safely in front of the seated avatar head', () => {
  for (const aspect of [16 / 9, 16 / 10, 4 / 3, 1, 0.5]) {
    const pose = getScreenZoomPose(aspect);
    assert.ok(
      pose.position[2] < AVATAR.headApproxZ - 0.12,
      `aspect ${aspect}: camera z=${pose.position[2]} too close to avatar head`,
    );
    assert.ok(pose.position[1] > DESK.topY);
  }
});

test('Responsive hero camera pulls back on narrow portrait screens', () => {
  const desktop = getResponsiveHeroPose(16 / 9);
  const mobile = getResponsiveHeroPose(390 / 844);
  const dDesktop = Math.hypot(
    desktop.position[0] - desktop.target[0],
    desktop.position[2] - desktop.target[2],
  );
  const dMobile = Math.hypot(
    mobile.position[0] - mobile.target[0],
    mobile.position[2] - mobile.target[2],
  );
  assert.ok(dMobile > dDesktop * 1.3);
});

test('Scene mode state machine handles full intro -> room -> screen -> room flow', () => {
  assert.equal(transitionSceneMode('intro', 'START'), 'dolly');
  assert.equal(transitionSceneMode('dolly', 'DOLLY_DONE'), 'room');
  assert.equal(transitionSceneMode('room', 'OPEN_SCREEN'), 'zoomingIn');
  assert.equal(transitionSceneMode('zoomingIn', 'ZOOM_IN_DONE'), 'screen');
  assert.equal(transitionSceneMode('screen', 'CLOSE_SCREEN'), 'zoomingOut');
  assert.equal(transitionSceneMode('zoomingOut', 'ZOOM_OUT_DONE'), 'room');
  assert.equal(transitionSceneMode('intro', 'AUTOSTART'), 'room');
  // Opening screen while still in intro is ignored
  assert.equal(transitionSceneMode('intro', 'OPEN_SCREEN'), 'intro');
  // User drag during dolly immediately releases to interactive room
  assert.equal(transitionSceneMode('dolly', 'USER_INTERACT'), 'room');
});

test('Bezier interpolation and easing curves honor exact endpoints', () => {
  const p0: [number, number, number] = [0, 0, 0];
  const p1: [number, number, number] = [1, 4, 2];
  const p2: [number, number, number] = [2, 0, 4];
  assert.deepEqual(evalQuadBezier(p0, p1, p2, 0), p0);
  assert.deepEqual(evalQuadBezier(p0, p1, p2, 1), p2);
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(1), 1);
  assert.ok(easeInOutCubic(0.5) === 0.5);
});

test('Analytical 2-bone IK preserves exact segment lengths and reaches target', () => {
  const root: [number, number, number] = [0.172, 1.0, 0.44];
  const target: [number, number, number] = [
    AVATAR.rightWristRest[0],
    AVATAR.rightWristRest[1],
    AVATAR.rightWristRest[2],
  ];
  const pole: [number, number, number] = [0.45, -0.85, 0.2];
  const { joint, end } = solveTwoBoneIK(
    root,
    target,
    pole,
    AVATAR.upperArmLength,
    AVATAR.forearmLength,
  );
  const seg1 = Math.hypot(joint[0] - root[0], joint[1] - root[1], joint[2] - root[2]);
  const seg2 = Math.hypot(end[0] - joint[0], end[1] - joint[1], end[2] - joint[2]);
  const err = Math.hypot(end[0] - target[0], end[1] - target[1], end[2] - target[2]);
  assert.ok(Math.abs(seg1 - AVATAR.upperArmLength) < 1e-4);
  assert.ok(Math.abs(seg2 - AVATAR.forearmLength) < 1e-4);
  assert.ok(err < 1e-4);
});

test('Typing kinematics and blink stay within natural normalized bounds', () => {
  let sawBlinkPeak = false;
  let sawFingerTap = false;
  for (let i = 0; i < 600; i++) {
    const t = i * 0.02;
    const sample = sampleTypingState(t);
    assert.ok(sample.blink >= 0 && sample.blink <= 1);
    if (sample.blink > 0.8) sawBlinkPeak = true;
    for (const f of [...sample.leftFingers, ...sample.rightFingers]) {
      assert.ok(f >= 0 && f <= 1);
      if (f > 0.7) sawFingerTap = true;
    }
  }
  assert.ok(sawBlinkPeak, 'expected periodic blink closure');
  assert.ok(sawFingerTap, 'expected periodic finger key taps');
  assert.equal(sampleBlinkAmount(0), 0);
  const reduced = sampleTypingState(2.5, true);
  assert.equal(reduced.headYaw, 0);
  assert.equal(reduced.blink, 0);
});

test('Tbilisi clock formats UTC+4 cleanly and placeholder URLs are flagged', () => {
  // 2026-06-15 10:15:30 UTC -> 14:15:30 in Asia/Tbilisi (UTC+4, no DST)
  const d = new Date('2026-06-15T10:15:30Z');
  assert.equal(formatTbilisiTime(d, true), '14:15:30');
  assert.equal(formatTbilisiTime(d, false), '14:15');

  assert.equal(isPlaceholderUrl('YOUR_LINKEDIN_URL'), true);
  assert.equal(isPlaceholderUrl(''), true);
  assert.equal(isPlaceholderUrl('#'), true);
  assert.equal(isPlaceholderUrl('https://linkedin.com/in/aleksandre'), false);
  assert.equal(isPlaceholderUrl('mailto:sandroshanidze6@gmail.com'), false);
});

test('Portfolio CTA label, LinkedIn link, and all 5 project URLs are live and non-placeholder', () => {
  assert.equal(PORTFOLIO_CONFIG.hud.openScreenLabel, 'Open Portfolio in Mac');
  assert.equal(PORTFOLIO_CONFIG.hud.openScreenMobileLabel, 'Open Portfolio in Mac');
  assert.equal(
    PORTFOLIO_CONFIG.contact.linkedinUrl,
    'https://ge.linkedin.com/in/aleksandre-shanidze-01ab24378',
  );
  assert.equal(isPlaceholderUrl(PORTFOLIO_CONFIG.contact.linkedinUrl), false);

  assert.equal(PORTFOLIO_CONFIG.projects.items.length, 5);
  const expectedUrls = [
    'https://codemania-992f.vercel.app/',
    'https://chronicle-580268655673.europe-west1.run.app/',
    'https://guiltypleasure.lovable.app/',
    'https://hidden-brushstroke-stories.lovable.app/',
    'https://epampo-funny-game.vercel.app/',
  ];
  assert.deepEqual(
    PORTFOLIO_CONFIG.projects.items.map((p) => p.url),
    expectedUrls,
  );
  for (const project of PORTFOLIO_CONFIG.projects.items) {
    assert.equal(isPlaceholderUrl(project.url), false, `${project.title} URL should not be placeholder`);
    assert.ok(project.url.startsWith('https://'));
  }
  assert.equal(
    PORTFOLIO_CONFIG.projects.items[4].description,
    'Built in 2 hours at EPAM Live, together with Mariam and Giorgi.',
  );
});

test('Sculpted head and hair-fuzz geometries have zero NaN vertices, normals, or bounding spheres', () => {
  const head = createSculptedHeadGeometry();
  const fuzz = createHairFuzzShellGeometry();
  try {
    for (const [label, geo] of [
      ['head', head],
      ['fuzz', fuzz],
    ] as const) {
      const pos = geo.attributes.position;
      const norm = geo.attributes.normal;
      assert.ok(pos.count > 1000, `${label} should have dense vertices`);
      for (let i = 0; i < pos.count; i++) {
        assert.ok(
          Number.isFinite(pos.getX(i)) &&
            Number.isFinite(pos.getY(i)) &&
            Number.isFinite(pos.getZ(i)),
          `${label} vertex ${i} is non-finite`,
        );
        assert.ok(
          Number.isFinite(norm.getX(i)) &&
            Number.isFinite(norm.getY(i)) &&
            Number.isFinite(norm.getZ(i)),
          `${label} normal ${i} is non-finite`,
        );
      }
      geo.computeBoundingSphere();
      assert.ok(
        geo.boundingSphere && Number.isFinite(geo.boundingSphere.radius) && geo.boundingSphere.radius < 0.25,
        `${label} bounding sphere invalid: ${geo.boundingSphere?.radius}`,
      );
    }
  } finally {
    head.dispose();
    fuzz.dispose();
  }
});

test('Scene mode FSM, zoom pose, and Review notepad labels are wired cleanly', () => {
  assert.equal(transitionSceneMode('intro', 'OPEN_NOTES'), 'intro');
  assert.equal(transitionSceneMode('room', 'OPEN_NOTES'), 'zoomingToNote');
  assert.equal(transitionSceneMode('screen', 'OPEN_NOTES'), 'zoomingToNote');
  assert.equal(transitionSceneMode('zoomingToNote', 'ZOOM_NOTE_IN_DONE'), 'notes');
  assert.equal(transitionSceneMode('notes', 'CLOSE_NOTES'), 'zoomingFromNote');
  assert.equal(transitionSceneMode('zoomingFromNote', 'ZOOM_NOTE_OUT_DONE'), 'room');

  assert.equal(PORTFOLIO_CONFIG.reviews.heading, 'Review');
  assert.ok(PORTFOLIO_CONFIG.hud.hintText.includes('Review note'));
  assert.equal(/about me/i.test(PORTFOLIO_CONFIG.hud.hintText), false);
  assert.equal(/google/i.test(PORTFOLIO_CONFIG.reviews.formPrompt), false);

  const notePose = getNotepadZoomPose();
  assert.ok(notePose.position[1] > DESK.topY + 0.2);
  assert.ok(notePose.position[2] > notePose.target[2]);
  assert.ok(Math.abs(notePose.target[1] - (DESK.topY + 0.013)) < 1e-6);
});

test('reviewValidation enforces blueprint bounds, trimming, sorting, and average rating', () => {
  const valid = validateReviewDraft({
    authorName: '  Mariam K. ',
    reviewerType: 'colleague',
    companyOrRole: ' EPAM Live ',
    rating: 5,
    message: '  Great teammate with calm energy and fast execution.  ',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.sanitized.authorName, 'Mariam K.');
  assert.equal(valid.sanitized.companyOrRole, 'EPAM Live');

  assert.equal(
    validateReviewDraft({ ...valid.sanitized, authorName: 'A' }).valid,
    false,
  );
  assert.equal(
    validateReviewDraft({ ...valid.sanitized, message: 'short' }).valid,
    false,
  );
  assert.equal(
    validateReviewDraft({ ...valid.sanitized, message: '        ' }).valid,
    false,
  );
  assert.equal(
    validateReviewDraft({ ...valid.sanitized, message: 'x'.repeat(1001) }).valid,
    false,
  );
  assert.equal(
    validateReviewDraft({ ...valid.sanitized, companyOrRole: 'c'.repeat(101) }).valid,
    false,
  );
  assert.equal(
    validateReviewDraft({ ...valid.sanitized, rating: 4.5 }).valid,
    false,
  );

  const sample: ReviewRecord[] = [
    {
      id: 'a',
      authorName: 'Older',
      reviewerType: 'friend',
      companyOrRole: '',
      rating: 4,
      message: 'First review written earlier.',
      status: 'published',
      createdAtMs: 1000,
    },
    {
      id: 'b',
      authorUid: 'legacy_u2',
      authorName: 'Newer',
      reviewerType: 'company',
      companyOrRole: 'Acme',
      rating: 5,
      message: 'Second review written later.',
      status: 'published',
      createdAtMs: 2000,
    },
  ];
  assert.deepEqual(
    sortReviewsNewestFirst(sample).map((r) => r.id),
    ['b', 'a'],
  );
  assert.equal(computeAverageRating(sample), 4.5);
  assert.equal(computeAverageRating([]), null);
  assert.equal(formatReviewDate(0), 'Just now');
});
