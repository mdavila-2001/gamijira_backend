/**
 * Fragmento compartido para traer, en la misma consulta que lista a varios usuarios, su configuración base
 * y sus accesorios equipados (sin N+1). Requiere el alias `u` (users) y entrega `"avatarConfig"` y `"equipped"`.
 * Se resuelve con `loadoutFromRow` de `avatar.rules.ts`.
 */
export const AVATAR_SELECT_SQL = `u.avatar_config AS "avatarConfig", eq.equipped AS "equipped"`;

export const AVATAR_LATERAL_SQL = `LEFT JOIN LATERAL (
  SELECT json_agg(json_build_object('category', s.category, 'effectKey', s.effect_key) ORDER BY s.category) AS equipped
  FROM user_inventory i JOIN shop_items s ON s.id = i.item_id
  WHERE i.user_id = u.id AND i.is_equipped AND i.quantity > 0 AND s.category IN ('HEADGEAR', 'EYEWEAR', 'FRAME')
) eq ON TRUE`;
