/**
 * Geocoding utility using Nominatim (OpenStreetMap)
 * Free service - no API key required
 * Rate limit: 1 request per second (fair use policy)
 */

interface GeocodeResult {
  lat: string;
  lon: string;
  display_name: string;
  address?: {
    road?: string;
    house_number?: string;
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    state?: string;
    province?: string;
    region?: string;
    county?: string;
    country?: string;
  };
}

interface Coordinates {
  latitude: string;
  longitude: string;
  formattedAddress?: string;
}

interface AddressSuggestion {
  displayName: string;
  shortAddress: string;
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

    // Helper function to extract single language from bilingual names
    // Belgian addresses often have format "French - Dutch"
    const extractSingleLanguage = (text: string | null | undefined): string | null => {
      if (!text) return null;
      // If contains " - ", take the last part (typically Dutch/Flemish)
      if (text.includes(" - ")) {
        const parts = text.split(" - ");
        return parts[parts.length - 1].trim();
      }
      return text.trim();
    };

    return data.map(result => {
      const addr = result.address;
      
      // Extract and clean up address components
      let street = addr?.road ? addr.road : null;
      if (street && addr?.house_number) {
        street = `${street} ${addr.house_number}`;
      }
      street = extractSingleLanguage(street);
      
      const city = extractSingleLanguage(
        addr?.city || addr?.town || addr?.village || addr?.municipality || null
      );
      
      const province = extractSingleLanguage(
        addr?.state || addr?.province || addr?.region || addr?.county || null
      );
      
      const shortAddress = [street, city, province]
        .filter(Boolean)
        .join(", ");

      return {
        displayName: result.display_name,
        shortAddress: shortAddress || result.display_name,
        lat: result.lat,
        lon: result.lon,
      };
    });
  } catch (error) {
    console.error("Address search error:", error);
    return [];
  }
}
