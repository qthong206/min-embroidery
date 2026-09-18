/**
 * categoryTreeHelper.js
 *
 * Helpers to build hierarchical category trees and detect descendant relationships.
 */

export function buildCategoryTree(categories = []) {
  if (!Array.isArray(categories)) return [];
  const map = new Map();
  const idSet = new Set(categories.map((c) => Number(c.id)));

  categories.forEach((c) => {
    const pId = c.parentId != null && c.parentId !== "" ? Number(c.parentId) : null;
    if (!map.has(pId)) map.set(pId, []);
    map.get(pId).push(c);
  });

  const result = [];
  const visited = new Set();

  function traverse(node, level, ancestors = []) {
    const numId = Number(node.id);
    if (visited.has(numId)) return;
    visited.add(numId);

    const prefix = level > 0 ? "\u2003".repeat(level) + "└─ " : "";
    result.push({
      ...node,
      level,
      displayName: prefix + node.name,
      ancestorIds: ancestors,
    });

    const children = map.get(numId) || [];
    for (const child of children) {
      traverse(child, level + 1, [...ancestors, numId]);
    }
  }

  // Roots: items whose parentId is null OR not in categories
  categories.forEach((c) => {
    const pId = c.parentId != null && c.parentId !== "" ? Number(c.parentId) : null;
    if (pId == null || !idSet.has(pId)) {
      traverse(c, 0, []);
    }
  });

  // Any unvisited nodes (e.g. disconnected loops)
  categories.forEach((c) => {
    if (!visited.has(Number(c.id))) {
      traverse(c, 0, []);
    }
  });

  return result;
}

export function getDescendantIds(categoryId, categories = []) {
  if (categoryId == null || !Array.isArray(categories)) return new Set();
  const targetId = Number(categoryId);
  const descendants = new Set();
  const map = new Map();

  categories.forEach((c) => {
    const pId = c.parentId != null && c.parentId !== "" ? Number(c.parentId) : null;
    if (!map.has(pId)) map.set(pId, []);
    map.get(pId).push(Number(c.id));
  });

  function collect(id) {
    const children = map.get(id) || [];
    for (const ch of children) {
      if (!descendants.has(ch)) {
        descendants.add(ch);
        collect(ch);
      }
    }
  }

  collect(targetId);
  return descendants;
}
