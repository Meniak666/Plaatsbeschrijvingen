/**
 * Geocoding utility using Nominatim (OpenStreetMap)
 * Free service - no API key required
 * Rate limit: 1 request per second (fair use policy)
 */

interface GeocodeResult {
  lat: string;
  lon: string;
  display_name: string;
}

interface Coordinates {
  latitude: string;
  longitude: string;
  formattedAddress?: string;
}

interface AddressSuggestion {
  displayName: string;
  lat: string;
  lon: string;
}

const NOMINATIM_API = "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "SafetyPro/1.0 (Safety Survey Management System)";

// Rate limiting: Store last request time
let lastRequestTime = 0;
const MIN_REQUEST_INTERVAL = 1000; // 1 second

/**
 * Geocode an address to coordinates
 * @param address - The address to geocode
 * @returns Coordinates or null if geocoding fails
 */
export async function geocodeAddress(address: string): Promise<Coordinates | null> {
  if (!address || address.trim().length === 0) {
    return null;
  }

  try {
    // Respect rate limiting
    const now = Date.now();
    const timeSinceLastRequest = now - lastRequestTime;
    if (timeSinceLastRequest < MIN_REQUEST_INTERVAL) {
      await new Promise(resolve => setTimeout(resolve, MIN_REQUEST_INTERVAL - timeSinceLastRequest));
    }
    lastRequestTime = Date.now();

    const params = new URLSearchParams({
      q: address.trim(),
      format: "json",
      limit: "1",
    });

    const response = await fetch(`${NOMINATIM_API}?${params}`, {
      headers: {
        "User-Agent": USER_AGENT,
      },
    });

    if (!response.ok) {
      console.error(`Geocoding failed: ${response.status} ${response.statusText}`);
      return null;
    }

    const data: GeocodeResult[] = await response.json();

    if (data && data.length > 0) {
      return {
        latitude: data[0].lat,
        longitude: data[0].lon,
        formattedAddress: data[0].display_name,
      };
    }

    console.warn(`No geocoding results found for address: ${address}`);
    return null;
  } catch (error) {
    console.error("Geocoding error:", error);
    return null;
  }
}

/**
 * Batch geocode multiple addresses with rate limiting
 * @param addresses - Array of addresses to geocode
 * @returns Array of coordinates (null for failed geocoding)
 */
export async function batchGeocodeAddresses(
  addresses: string[]
): Promise<(Coordinates | null)[]> {
  const results: (Coordinates | null)[] = [];

  for (const address of addresses) {
    const coords = await geocodeAddress(address);
    results.push(coords);
  }

  return results;
}

/**
 * Search for address suggestions based on partial input
 * @param query - The partial address to search for
 * @param limit - Maximum number of suggestions to return (default: 5)
 * @returns Array of address suggestions
 */
export async function searchAddresses(
  query: string,
  limit: number = 5
): Promise<AddressSuggestion[]> {
  if (!query || query.trim().length < 3) {
    return [];
  }

  try {
    // Respect rate limiting
    const now = Date.now();
    const timeSinceLastRequest = now - lastRequestTime;
    if (timeSinceLastRequest < MIN_REQUEST_INTERVAL) {
      await new Promise(resolve => setTimeout(resolve, MIN_REQUEST_INTERVAL - timeSinceLastRequest));
    }
    lastRequestTime = Date.now();

    const params = new URLSearchParams({
      q: query.trim(),
      format: "json",
      limit: limit.toString(),
      addressdetails: "1",
    });

    const response = await fetch(`${NOMINATIM_API}?${params}`, {
      headers: {
        "User-Agent": USER_AGENT,
      },
    });

    if (!response.ok) {
      console.error(`Address search failed: ${response.status} ${response.statusText}`);
      return [];
    }

    const data: GeocodeResult[] = await response.json();

    return data.map(result => ({
      displayName: result.display_name,
      lat: result.lat,
      lon: result.lon,
    }));
  } catch (error) {
    console.error("Address search error:", error);
    return [];
  }
}
