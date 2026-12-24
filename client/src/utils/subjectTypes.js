export const SUBJECT_TYPE = {
  BOOK: 1,
  ANIME: 2,
  MUSIC: 3,
  GAME: 4,
  REAL: 6
};

export const ALL_CHARACTER_SUBJECT_TYPES = [
  SUBJECT_TYPE.BOOK,
  SUBJECT_TYPE.ANIME,
  SUBJECT_TYPE.GAME,
  SUBJECT_TYPE.REAL
];

export const SUBJECT_TYPE_LABELS = {
  [SUBJECT_TYPE.BOOK]: '书籍',
  [SUBJECT_TYPE.ANIME]: '动漫',
  [SUBJECT_TYPE.MUSIC]: '音乐',
  [SUBJECT_TYPE.GAME]: '游戏',
  [SUBJECT_TYPE.REAL]: '三次元'
};

const GAME_INDEX_PRESET_IDS = new Set(['77344', '77186', '76637']);
const VALID_CHARACTER_TYPE_SET = new Set(ALL_CHARACTER_SUBJECT_TYPES);

const STRING_TYPE_MAP = new Map([
  ['1', SUBJECT_TYPE.BOOK],
  ['2', SUBJECT_TYPE.ANIME],
  ['4', SUBJECT_TYPE.GAME],
  ['6', SUBJECT_TYPE.REAL],
  ['书籍', SUBJECT_TYPE.BOOK],
  ['动漫', SUBJECT_TYPE.ANIME],
  ['动画', SUBJECT_TYPE.ANIME],
  ['游戏', SUBJECT_TYPE.GAME],
  ['三次元', SUBJECT_TYPE.REAL]
]);

function normalizeFilterTypes(types) {
  const unique = new Set();
  for (const type of types) {
    if (VALID_CHARACTER_TYPE_SET.has(type)) {
      unique.add(type);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

/**
 * Resolve the primary Bangumi SubjectType array from gameSettings.metaTags.
 */
export function getPrimarySubjectTypes(metaTags) {
  const primaryTag = Array.isArray(metaTags) ? (metaTags[0] || '') : '';

  if (primaryTag === '书籍') {
    return [SUBJECT_TYPE.BOOK];
  }
  if (primaryTag === '游戏' || primaryTag === 'Galgame') {
    return [SUBJECT_TYPE.GAME];
  }
  if (primaryTag === '三次元') {
    return [SUBJECT_TYPE.REAL];
  }
  if (primaryTag === '全部') {
    return [...ALL_CHARACTER_SUBJECT_TYPES];
  }

  return [SUBJECT_TYPE.ANIME];
}

/**
 * Parse a numeric code or Chinese label into a character-bearing SubjectType, or null.
 */
export function parseSubjectType(type) {
  if (typeof type === 'number') {
    return VALID_CHARACTER_TYPE_SET.has(type) ? type : null;
  }
  if (typeof type === 'string') {
    return STRING_TYPE_MAP.get(type.trim()) ?? null;
  }
  return null;
}

/**
 * Extract deduplicated valid SubjectTypes from custom addedSubjects.
 */
export function extractAddedSubjectTypes(addedSubjects) {
  if (!Array.isArray(addedSubjects)) {
    return [];
  }

  const types = new Set();
  for (const subject of addedSubjects) {
    const parsed = parseSubjectType(subject?.rawType ?? subject?.type);
    if (parsed !== null) {
      types.add(parsed);
    }
  }
  return Array.from(types);
}

/**
 * Resolve server filter types and optional client priority ordering for subject search.
 */
export function resolveSubjectSearchConfig(gameSettings) {
  if (!gameSettings) {
    return {
      filterTypes: [...ALL_CHARACTER_SUBJECT_TYPES],
      priorityTypes: []
    };
  }

  const addedTypes = extractAddedSubjectTypes(gameSettings.addedSubjects);

  if (gameSettings.useIndex && gameSettings.indexId) {
    if (GAME_INDEX_PRESET_IDS.has(String(gameSettings.indexId))) {
      return {
        filterTypes: normalizeFilterTypes([SUBJECT_TYPE.ANIME, SUBJECT_TYPE.GAME, ...addedTypes]),
        priorityTypes: [SUBJECT_TYPE.GAME]
      };
    }

    return {
      filterTypes: [...ALL_CHARACTER_SUBJECT_TYPES],
      priorityTypes: []
    };
  }

  const primaryTypes = getPrimarySubjectTypes(gameSettings.metaTags);
  return {
    filterTypes: normalizeFilterTypes([...primaryTypes, ...addedTypes]),
    priorityTypes: []
  };
}

/**
 * Return the allowed Bangumi SubjectType IDs for the given game settings.
 */
export function getPossibleSubjectTypes(gameSettings) {
  return resolveSubjectSearchConfig(gameSettings).filterTypes;
}

/**
 * Build the POST /v0/search/subjects payload, or null when keyword is blank.
 */
export function buildSubjectSearchPayload(keyword, gameSettings = null) {
  const trimmed = String(keyword || '').trim();
  if (!trimmed) {
    return null;
  }

  const { filterTypes } = resolveSubjectSearchConfig(gameSettings);
  return {
    keyword: trimmed,
    filter: {
      type: filterTypes
    }
  };
}

/**
 * Filter, format, and optionally prioritize Bangumi subject search results.
 */
export function formatSubjectSearchResults(rawSubjects, searchConfig, formatImageUrl = (url) => url) {
  if (!Array.isArray(rawSubjects)) {
    return [];
  }

  const filterTypes = Array.isArray(searchConfig?.filterTypes)
    ? searchConfig.filterTypes
    : ALL_CHARACTER_SUBJECT_TYPES;
  const priorityTypes = Array.isArray(searchConfig?.priorityTypes)
    ? searchConfig.priorityTypes
    : [];
  const allowedSet = new Set(filterTypes);

  const formatted = rawSubjects
    .filter(subject => subject && allowedSet.has(subject.type))
    .map(subject => ({
      id: subject.id,
      name: subject.name,
      name_cn: subject.name_cn,
      image: formatImageUrl(subject.images?.grid || subject.images?.medium || ''),
      date: subject.date,
      type: SUBJECT_TYPE_LABELS[subject.type] || '未知',
      rawType: subject.type
    }));

  if (priorityTypes.length > 0) {
    const getPriorityRank = (rawType) => {
      const idx = priorityTypes.indexOf(rawType);
      return idx === -1 ? priorityTypes.length : idx;
    };
    formatted.sort((a, b) => getPriorityRank(a.rawType) - getPriorityRank(b.rawType));
  }

  return formatted;
}
