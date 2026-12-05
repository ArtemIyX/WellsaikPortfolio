import catalog from '@content/catalog.json'
import assets from '@content/asset-manifest.json'
import routeMetadata from '@content/route-manifest.json'

export { catalog, routeMetadata }

const assetsById = new Map(assets.map((asset) => [asset.id, asset]))

export function assetRecord(id: string | undefined) {
  return id === undefined ? undefined : assetsById.get(id)
}

export function assetUrl(id: string | undefined) {
  const asset = assetRecord(id)
  return asset ? import.meta.env.BASE_URL + asset.path : undefined
}
