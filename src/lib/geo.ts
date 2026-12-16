/**
 * Calcula a distância em metros entre duas coordenadas geográficas usando a fórmula de Haversine.
 */
export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6_371_000; // raio da Terra em metros
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function formatDistanceLabel(meters: number): string {
  if (meters < 1000) {
    return `${meters} m`;
  }
  return `${(meters / 1000).toFixed(1).replace(".", ",")} km`;
}

/**
 * Normaliza texto de coordenada digitado (aceita vírgula ou ponto decimal).
 */
export function normalizeCoordinateText(raw: string): string {
  return raw.trim().replace(",", ".");
}

/**
 * Converte string de coordenada para número finito ou null se vazio/inválido.
 */
export function parseCoordinateInput(raw: string): number | null {
  const normalized = normalizeCoordinateText(raw);
  if (!normalized) return null;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

/**
 * Extrai latitude e longitude de textos como "-23.52762, -46.73178" ou links do Google Maps.
 */
export function parseCoordinatesOrMapsUrl(
  raw: string
): { latitude: number; longitude: number } | null {
  const text = raw.trim();
  if (!text) return null;

  const validatePair = (lat: number, lng: number) => {
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return null;
    }
    return { latitude: lat, longitude: lng };
  };

  // 1. Padrão Google Maps @lat,lng
  const atMatch = text.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    return validatePair(Number(atMatch[1]), Number(atMatch[2]));
  }

  // 2. Padrão Google Maps !3dlat!4dlng
  const bangMatch = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (bangMatch) {
    return validatePair(Number(bangMatch[1]), Number(bangMatch[2]));
  }

  // 3. Padrão query string ?q=lat,lng ou &query=lat,lng ou ll=lat,lng
  const queryMatch = text.match(
    /[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/
  );
  if (queryMatch) {
    return validatePair(Number(queryMatch[1]), Number(queryMatch[2]));
  }

  // 4. Par numérico direto: "-23.52762, -46.73178" ou "-23,52762; -46,73178"
  const pairMatch = text.match(
    /^(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)$/
  );
  if (pairMatch) {
    const lat = Number(pairMatch[1].replace(",", "."));
    const lng = Number(pairMatch[2].replace(",", "."));
    return validatePair(lat, lng);
  }

  return null;
}
