/**
 * Chart.js wrapper for plain JavaScript usage
 * This file provides a module export for Chart.js which is loaded via CDN
 */

// Chart.js is loaded globally via CDN in index.html
// This wrapper allows it to be imported in module contexts if needed
export const Chart = typeof window !== "undefined" && window.Chart ? window.Chart : null

// Re-export for default import pattern
export default Chart
