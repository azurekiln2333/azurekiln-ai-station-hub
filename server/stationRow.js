// 种子站点写入 stations 表时的列与取值，seed.js 和 sync-seed.js 共用
export const stationColumns = [
  "id", "name", "tagline", "description", "url", "api_endpoint", "cdk_url", "board_slug", "category", "tags", "models",
  "model_links", "region", "latency", "uptime", "status", "security", "pricing", "launch_label", "icon", "icon_url",
  "accent", "featured", "sort_order", "click_count", "supports_checkin", "checkin_quota", "score", "api_shape",
  "use_cases", "docs"
];

export function stationRowValues(station, index) {
  return [
    station.id,
    station.name,
    station.tagline,
    station.description,
    station.url,
    station.apiEndpoint || station.url,
    station.cdkUrl || "",
    station.boardSlug || "relay",
    station.category,
    JSON.stringify(station.tags),
    JSON.stringify(station.models),
    JSON.stringify(station.modelLinks || []),
    station.region,
    station.latency,
    station.uptime || "99.9%",
    station.status,
    JSON.stringify(station.security),
    station.pricing,
    station.launchLabel,
    station.icon,
    station.iconUrl || "",
    station.accent,
    station.featured ? 1 : 0,
    station.sortOrder || (index + 1) * 10,
    station.clickCount || 0,
    station.supportsCheckin ? 1 : 0,
    station.checkinQuota || "",
    station.score,
    station.apiShape,
    JSON.stringify(station.useCases),
    station.docs
  ];
}
