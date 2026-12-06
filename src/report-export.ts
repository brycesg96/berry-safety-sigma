// Keep workbook generation out of the account and workspace startup graph.
export const buildExcel:typeof import('./export').buildExcel=(...args)=>import('./export').then(module=>module.buildExcel(...args));
export const exportExcel:typeof import('./export').exportExcel=(...args)=>import('./export').then(module=>module.exportExcel(...args));
