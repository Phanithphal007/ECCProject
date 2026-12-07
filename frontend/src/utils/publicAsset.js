/**
 * Builds a deployment-safe public asset URL that respects Vite's BASE_URL
 * (works on root `/`, subfolder `/edumanage/`, and local dev server).
 */
export const publicAsset = (path) => {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${String(path || '').replace(/^\/+/, '')}`;
};

export const ECC_MEDIA = {
  classroomLearning01: {
    path: 'images/ecc/classroom-learning-01.webp',
    width: 1024,
    height: 768,
    altKey: 'publicSite.alt.classroom01',
    defaultAlt: 'Students and teacher in an English class at English for Communication Centre',
  },
  classroomLearning02: {
    path: 'images/ecc/classroom-learning-02.webp',
    width: 1024,
    height: 576,
    altKey: 'publicSite.alt.classroom02',
    defaultAlt: 'Cambodian students writing and studying English together at wooden desks',
  },
  communityEvent: {
    path: 'images/ecc/community-event.webp',
    width: 1024,
    height: 768,
    altKey: 'publicSite.alt.communityEvent',
    defaultAlt: 'Participants exchanging a formal handshake during a community gathering',
  },
  teamGroup: {
    path: 'images/ecc/team-group.webp',
    width: 805,
    height: 1024,
    altKey: 'publicSite.alt.teamGroup',
    defaultAlt: 'Group photograph of three community members standing together in formal attire',
  },
  professionalPortrait: {
    path: 'images/ecc/professional-portrait.webp',
    width: 796,
    height: 1024,
    altKey: 'publicSite.alt.professionalPortrait',
    defaultAlt: 'Professional portrait of an ECC community member in a navy suit and blue tie',
  },
};

export const ECC_BRAND_LOGO_PATH = 'assets/ecc-logo.png';
