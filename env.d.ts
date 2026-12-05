/// <reference types="vite/client" />

declare module '@content/catalog.json' {
  const catalog: import('./src/domain/content/catalog-types').PortfolioCatalog
  export default catalog
}

declare module '@content/asset-manifest.json' {
  const assets: ReadonlyArray<import('./src/domain/content/schema').AssetRecord>
  export default assets
}

declare module '@content/route-manifest.json' {
  const routes: ReadonlyArray<import('./src/domain/content/catalog-types').RouteMetadata>
  export default routes
}
