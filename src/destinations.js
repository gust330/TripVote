const art = import.meta.env.BASE_URL + 'destinations/'
export const coastArt = art + 'coast.webp'
const artwork = new Map([
  ['madeira', 'madeira.webp'],
  ['sevilha', 'sevilha.webp'],
  ['dolomitas', 'dolomitas.webp']
])

export function destinationArt(title) {
  const [place] = title.split(',')
  const key = place.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-PT')
  const image = artwork.get(key)
  return image ? art + image : coastArt
}
