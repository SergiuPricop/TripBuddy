import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface AmadeusTokenResponse {
  access_token: string;
  expires_in: number;
}

interface FlightOffer {
  price: {
    total: string;
    currency: string;
  };
  itineraries: Array<{
    segments: Array<{
      departure: {
        iataCode: string;
        at: string;
      };
      arrival: {
        iataCode: string;
        at: string;
      };
      carrierCode: string;
      number: string;
    }>;
  }>;
}

interface HotelOffer {
  hotel: {
    name: string;
    cityCode: string;
  };
  offers: Array<{
    price: {
      total: string;
      currency: string;
    };
    room: {
      typeEstimated: {
        category: string;
      };
    };
  }>;
}

async function getAccessToken(): Promise<string> {
  const clientId = Deno.env.get('AMADEUS_CLIENT_ID');
  const clientSecret = Deno.env.get('AMADEUS_SECRET');

  if (!clientId || !clientSecret) {
    console.error('Missing credentials:', { 
      hasClientId: !!clientId, 
      hasSecret: !!clientSecret 
    });
    throw new Error('Amadeus credentials not configured');
  }

  console.log('Attempting to get access token...');
  
  const response = await fetch('https://api.amadeus.com/v1/security/oauth2/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: `grant_type=client_credentials&client_id=${encodeURIComponent(clientId)}&client_secret=${encodeURIComponent(clientSecret)}`,
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Token request failed:', response.status, errorText);
    throw new Error(`Failed to get access token: ${response.status} - ${errorText}`);
  }

  const data: AmadeusTokenResponse = await response.json();
  console.log('Access token obtained successfully');
  return data.access_token;
}

// Cache for airline names to avoid repeated API calls
const airlineCache = new Map<string, string>();

async function getAirlineName(accessToken: string, carrierCode: string): Promise<string> {
  // Check cache first
  if (airlineCache.has(carrierCode)) {
    return airlineCache.get(carrierCode)!;
  }

  try {
    const url = new URL('https://api.amadeus.com/v1/reference-data/airlines');
    url.searchParams.append('airlineCodes', carrierCode);

    const response = await fetch(url.toString(), {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      console.error(`Failed to fetch airline name for ${carrierCode}`);
      return carrierCode; // Return carrier code if lookup fails
    }

    const data = await response.json();
    const airlineName = data.data?.[0]?.businessName || data.data?.[0]?.commonName || carrierCode;
    
    // Cache the result
    airlineCache.set(carrierCode, airlineName);
    console.log(`Fetched airline name for ${carrierCode}: ${airlineName}`);
    
    return airlineName;
  } catch (error) {
    console.error(`Error fetching airline name for ${carrierCode}:`, error);
    return carrierCode; // Return carrier code if lookup fails
  }
}

async function searchFlights(
  accessToken: string,
  originCode: string,
  destinationCode: string,
  departureDate: string,
  returnDate: string,
  maxPrice: number
): Promise<FlightOffer[]> {
  // Search from multiple English airports
  const englishAirports = [
    'LHR', // Heathrow
    'LGW', // Gatwick
    'LTN', // Luton
    'STN', // Stansted
    'LCY', // London City
    'MAN', // Manchester
    'BHX', // Birmingham
  ];

  let allFlights: FlightOffer[] = [];

  // Search from each airport and collect all results
  for (const airport of englishAirports) {
    console.log(`Searching flights from ${airport} to ${destinationCode}`);
    
    try {
      const flights = await searchFlightsWithParams(
        accessToken,
        airport,
        destinationCode,
        departureDate,
        returnDate,
        maxPrice,
        '3'
      );

      if (flights.length > 0) {
        console.log(`Found ${flights.length} flights from ${airport}`);
        allFlights = [...allFlights, ...flights];
      }
    } catch (error) {
      console.error(`Error searching from ${airport}:`, error);
      // Continue to next airport
    }
  }

  // If we have flights, return them sorted by price
  if (allFlights.length > 0) {
    return allFlights.sort((a, b) => parseFloat(a.price.total) - parseFloat(b.price.total));
  }

  console.log('No flights found from any English airport, trying without price constraint...');

  // Fallback: try again without price constraint
  for (const airport of englishAirports.slice(0, 4)) { // Just try main London airports
    try {
      const flights = await searchFlightsWithParams(
        accessToken,
        airport,
        destinationCode,
        departureDate,
        returnDate,
        undefined,
        '3'
      );

      if (flights.length > 0) {
        console.log(`Found ${flights.length} flights from ${airport} (no price limit)`);
        allFlights = [...allFlights, ...flights];
      }
    } catch (error) {
      console.error(`Error searching from ${airport}:`, error);
    }
  }

  if (allFlights.length > 0) {
    return allFlights.sort((a, b) => parseFloat(a.price.total) - parseFloat(b.price.total));
  }

  console.log('No flights found after all attempts');
  return [];
}

async function searchFlightsWithParams(
  accessToken: string,
  originCode: string,
  destinationCode: string,
  departureDate: string,
  returnDate: string,
  maxPrice: number | undefined,
  maxResults: string
): Promise<FlightOffer[]> {
  const url = new URL('https://api.amadeus.com/v2/shopping/flight-offers');
  url.searchParams.append('originLocationCode', originCode);
  url.searchParams.append('destinationLocationCode', destinationCode);
  url.searchParams.append('departureDate', departureDate);
  url.searchParams.append('returnDate', returnDate);
  url.searchParams.append('adults', '1');
  url.searchParams.append('currencyCode', 'GBP');
  url.searchParams.append('max', maxResults);
  
  if (maxPrice !== undefined) {
    url.searchParams.append('maxPrice', maxPrice.toString());
  }

  try {
    const response = await fetch(url.toString(), {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Flight search failed for ${originCode}->${destinationCode}:`, errorText);
      return [];
    }

    const data = await response.json();
    return data.data || [];
  } catch (error) {
    console.error('Flight search error:', error);
    return [];
  }
}

async function getHotelImage(hotelName: string, cityName: string, usedImageIds: Set<string>): Promise<string> {
  const unsplashAccessKey = Deno.env.get('UNSPLASH_ACCESS_KEY');
  
  // Fallback images pool for when Unsplash fails or rate limits
  const fallbackImages = [
    'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&h=800&fit=crop&q=95',
    'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=1200&h=800&fit=crop&q=95',
    'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=1200&h=800&fit=crop&q=95',
    'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=1200&h=800&fit=crop&q=95',
    'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=1200&h=800&fit=crop&q=95',
  ];
  
  if (!unsplashAccessKey) {
    console.warn('Unsplash access key not found, using fallback image');
    const index = Math.floor(Math.random() * fallbackImages.length);
    return fallbackImages[index];
  }

  try {
    // Improve query for better hotel images - use city + luxury hotel for more relevant results
    let query = cityName === 'Edinburgh' 
      ? `${cityName} Scotland luxury boutique hotel room interior`
      : cityName === 'Budapest'
      ? `${cityName} Hungary luxury hotel interior`
      : cityName === 'Istanbul'
      ? `${cityName} Turkey luxury hotel interior Bosphorus`
      : `${hotelName} ${cityName} hotel`;
    let url = new URL('https://api.unsplash.com/search/photos');
    url.searchParams.append('query', query);
    url.searchParams.append('per_page', '5');
    url.searchParams.append('orientation', 'landscape');

    let response = await fetch(url.toString(), {
      headers: {
        'Authorization': `Client-ID ${unsplashAccessKey}`,
      },
    });

    if (!response.ok) {
      console.error('Unsplash API error:', await response.text());
      return 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&h=800&fit=crop&q=95';
    }

    let data = await response.json();
    
    if (data.results && data.results.length > 0) {
      // Find first unique image
      for (const result of data.results) {
        if (!usedImageIds.has(result.id)) {
          usedImageIds.add(result.id);
          console.log(`Found unique image for hotel: ${hotelName}`);
          // Use raw URL with proper parameters to avoid duplicates
          return `${result.urls.raw}&w=1200&h=800&fit=crop&q=95`;
        }
      }
    }

    console.log(`No unique image for ${hotelName}, using city fallback`);
    query = `${cityName} luxury hotel interior`;
    url = new URL('https://api.unsplash.com/search/photos');
    url.searchParams.append('query', query);
    url.searchParams.append('per_page', '5');
    url.searchParams.append('orientation', 'landscape');

    response = await fetch(url.toString(), {
      headers: {
        'Authorization': `Client-ID ${unsplashAccessKey}`,
      },
    });

    if (response.ok) {
      data = await response.json();
      if (data.results && data.results.length > 0) {
        for (const result of data.results) {
          if (!usedImageIds.has(result.id)) {
            usedImageIds.add(result.id);
            // Use raw URL with proper parameters to avoid duplicates
            return `${result.urls.raw}&w=1200&h=800&fit=crop&q=95`;
          }
        }
      }
    }
  } catch (error) {
    console.error('Error fetching hotel image:', error);
  }

  // Return a unique fallback image from the pool
  const unusedFallbacks = fallbackImages.filter(img => !usedImageIds.has(img));
  if (unusedFallbacks.length > 0) {
    const selectedFallback = unusedFallbacks[0];
    usedImageIds.add(selectedFallback);
    return selectedFallback;
  }
  
  // If all fallbacks used, return random one
  return fallbackImages[Math.floor(Math.random() * fallbackImages.length)];
}

async function getMultipleHotelImages(hotelName: string, cityName: string, usedImageIds: Set<string>, count: number = 4): Promise<string[]> {
  const unsplashAccessKey = Deno.env.get('UNSPLASH_ACCESS_KEY');
  const images: string[] = [];
  
  const fallbackImages = [
    'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&h=800&fit=crop&q=95',
    'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=1200&h=800&fit=crop&q=95',
    'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=1200&h=800&fit=crop&q=95',
    'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=1200&h=800&fit=crop&q=95',
    'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=1200&h=800&fit=crop&q=95',
  ];
  
  if (!unsplashAccessKey) {
    return fallbackImages.slice(0, count);
  }

  try {
    const queries = [
      `${cityName} luxury hotel lobby`,
      `${cityName} hotel room interior`,
      `${cityName} hotel pool`,
      `${cityName} hotel restaurant`
    ];
    
    for (let i = 0; i < Math.min(count, queries.length); i++) {
      const url = new URL('https://api.unsplash.com/search/photos');
      url.searchParams.append('query', queries[i]);
      url.searchParams.append('per_page', '3');
      url.searchParams.append('orientation', 'landscape');

      const response = await fetch(url.toString(), {
        headers: { 'Authorization': `Client-ID ${unsplashAccessKey}` }
      });

      if (response.ok) {
        const data = await response.json();
        if (data.results && data.results.length > 0) {
          for (const result of data.results) {
            if (!usedImageIds.has(result.id) && images.length < count) {
              usedImageIds.add(result.id);
              images.push(`${result.urls.raw}&w=1200&h=800&fit=crop&q=95`);
              break;
            }
          }
        }
      }
      
      if (images.length >= count) break;
    }
  } catch (error) {
    console.error('Error fetching multiple hotel images:', error);
  }

  // Fill remaining slots with fallbacks if needed
  while (images.length < count) {
    const unusedFallback = fallbackImages.find(img => !images.includes(img));
    if (unusedFallback) {
      images.push(unusedFallback);
    } else {
      break;
    }
  }

  return images.length > 0 ? images : fallbackImages.slice(0, count);
}

async function getWeatherData(cityName: string): Promise<any> {
  const apiKey = Deno.env.get('OPENWEATHER_API_KEY');
  
  if (!apiKey) {
    console.warn('OpenWeather API key not configured');
    return null;
  }

  try {
    const url = new URL('https://api.openweathermap.org/data/2.5/weather');
    url.searchParams.append('q', cityName);
    url.searchParams.append('appid', apiKey);
    url.searchParams.append('units', 'metric');

    const response = await fetch(url.toString());

    if (!response.ok) {
      console.error('OpenWeather API error:', await response.text());
      return null;
    }

    const data = await response.json();
    
    return {
      temp: Math.round(data.main.temp),
      description: data.weather[0].description,
      icon: data.weather[0].icon,
      humidity: data.main.humidity,
      windSpeed: Math.round(data.wind.speed * 3.6), // Convert m/s to km/h
    };
  } catch (error) {
    console.error('Error fetching weather data:', error);
    return null;
  }
}

async function getFallbackHotels(cityName: string, cityCode: string): Promise<any[]> {
  console.log(`Using fallback hotels for ${cityName}`);
  
  // Generate realistic fallback hotels based on the destination
  const hotelTemplates = [
    { 
      suffix: 'Grand Hotel', 
      stars: 4, 
      priceMultiplier: 1.3,
      description: 'Luxurious hotel in the heart of the city with stunning views and premium amenities.',
      rating: 4.5,
      location: 'City Center',
      distance: '0.5 km from center',
      breakfast: true,
      cancellation: 'Free cancellation up to 24 hours before check-in'
    },
    { 
      suffix: 'City Hotel', 
      stars: 3, 
      priceMultiplier: 1.0,
      description: 'Comfortable and modern hotel with excellent location and great value for money.',
      rating: 4.2,
      location: 'Downtown',
      distance: '1.2 km from center',
      breakfast: true,
      cancellation: 'Free cancellation up to 48 hours before check-in'
    },
    { 
      suffix: 'Budget Inn', 
      stars: 2, 
      priceMultiplier: 0.7,
      description: 'Clean and affordable accommodation perfect for budget-conscious travelers.',
      rating: 3.8,
      location: 'City Outskirts',
      distance: '3.5 km from center',
      breakfast: false,
      cancellation: 'Non-refundable'
    },
  ];

  return hotelTemplates.map((template) => {
    const basePrice = 80;
    const price = (basePrice * template.priceMultiplier).toFixed(2);
    const amenities = template.stars >= 4 
      ? ['Free WiFi', 'Restaurant', 'Fitness Center', 'Room Service', 'Air Conditioning', 'Mini Bar']
      : template.stars >= 3
      ? ['Free WiFi', 'Restaurant', 'Air Conditioning', 'Room Service']
      : ['Free WiFi', 'Air Conditioning'];

    return {
      hotel: {
        name: `${cityName} ${template.suffix}`,
        cityCode: cityCode,
      },
      offers: [
        {
          price: {
            total: price,
            currency: 'GBP',
          },
          room: {
            typeEstimated: {
              category: template.stars >= 4 ? 'Deluxe Room' : template.stars >= 3 ? 'Standard Room' : 'Economy Room',
            },
          },
        },
      ],
      amenities,
      stars: template.stars,
      description: template.description,
      guestRating: template.rating,
      location: template.location,
      distanceFromCenter: template.distance,
      checkIn: '15:00',
      checkOut: '11:00',
      breakfastIncluded: template.breakfast,
      cancellationPolicy: template.cancellation,
    };
  });
}

async function getHotelRatings(accessToken: string, hotelIds: string[]): Promise<Record<string, any>> {
  if (hotelIds.length === 0) return {};
  
  try {
    const url = new URL('https://api.amadeus.com/v2/e-reputation/hotel-sentiments');
    url.searchParams.append('hotelIds', hotelIds.join(','));

    const response = await fetch(url.toString(), {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Hotel Ratings API error:`, response.status, errorText);
      return {};
    }

    const data = await response.json();
    const ratingsMap: Record<string, any> = {};
    
    (data.data || []).forEach((rating: any) => {
      ratingsMap[rating.hotelId] = rating;
    });
    
    console.log(`Fetched ratings for ${Object.keys(ratingsMap).length} hotels`);
    return ratingsMap;
  } catch (error) {
    console.error('Error fetching hotel ratings:', error);
    return {};
  }
}

async function getHotelPhotos(hotelName: string, location: string): Promise<string[]> {
  const GOOGLE_API_KEY = Deno.env.get('GOOGLE_PLACES_API_KEY');
  if (!GOOGLE_API_KEY) {
    console.error('Google Places API key not configured');
    return [];
  }

  try {
    // Step 1: Search for the hotel to get place_id
    const searchUrl = new URL('https://maps.googleapis.com/maps/api/place/findplacefromtext/json');
    searchUrl.searchParams.append('input', `${hotelName} ${location}`);
    searchUrl.searchParams.append('inputtype', 'textquery');
    searchUrl.searchParams.append('fields', 'place_id,photos');
    searchUrl.searchParams.append('key', GOOGLE_API_KEY);

    const searchResponse = await fetch(searchUrl.toString());
    if (!searchResponse.ok) {
      console.error(`Google Places search error: ${searchResponse.status}`);
      return [];
    }

    const searchData = await searchResponse.json();
    if (!searchData.candidates || searchData.candidates.length === 0) {
      console.log(`No place found for ${hotelName}`);
      return [];
    }

    const placeId = searchData.candidates[0].place_id;

    // Step 2: Get place details with photos
    const detailsUrl = new URL('https://maps.googleapis.com/maps/api/place/details/json');
    detailsUrl.searchParams.append('place_id', placeId);
    detailsUrl.searchParams.append('fields', 'photos');
    detailsUrl.searchParams.append('key', GOOGLE_API_KEY);

    const detailsResponse = await fetch(detailsUrl.toString());
    if (!detailsResponse.ok) {
      console.error(`Google Places details error: ${detailsResponse.status}`);
      return [];
    }

    const detailsData = await detailsResponse.json();
    const photos = detailsData.result?.photos || [];

    if (photos.length === 0) {
      console.log(`No photos found for ${hotelName}`);
      return [];
    }

    // Step 3: Construct photo URLs (up to 5 photos)
    const photoUrls = photos.slice(0, 5).map((photo: any) => {
      return `https://maps.googleapis.com/maps/api/place/photo?maxwidth=1200&photo_reference=${photo.photo_reference}&key=${GOOGLE_API_KEY}`;
    });

    console.log(`Found ${photoUrls.length} photos for ${hotelName}`);
    return photoUrls;
  } catch (error) {
    console.error(`Error fetching photos for ${hotelName}:`, error);
    return [];
  }
}

async function searchHotelsGooglePlaces(
  cityName: string,
  cityCode: string,
  maxPricePerNight: number
): Promise<any[]> {
  const GOOGLE_API_KEY = Deno.env.get('GOOGLE_PLACES_API_KEY');
  if (!GOOGLE_API_KEY) {
    console.error('Google Places API key not configured');
    return getFallbackHotels(cityName, cityCode);
  }

  try {
    console.log(`Searching Google Places for hotels in ${cityName}`);

    // Step 1: Text search for hotels in the city
    const searchUrl = new URL('https://maps.googleapis.com/maps/api/place/textsearch/json');
    searchUrl.searchParams.append('query', `hotels in ${cityName}`);
    searchUrl.searchParams.append('type', 'lodging');
    searchUrl.searchParams.append('key', GOOGLE_API_KEY);

    const searchResponse = await fetch(searchUrl.toString());
    if (!searchResponse.ok) {
      console.error(`Google Places search error: ${searchResponse.status}`);
      return getFallbackHotels(cityName, cityCode);
    }

    const searchData = await searchResponse.json();
    if (!searchData.results || searchData.results.length === 0) {
      console.log(`No hotels found in ${cityName}`);
      return getFallbackHotels(cityName, cityCode);
    }

    console.log(`Found ${searchData.results.length} hotels from Google Places`);

    // Take top hotels based on rating and filter
    const topHotels = searchData.results
      .filter((place: any) => place.rating && place.rating >= 3.5)
      .sort((a: any, b: any) => (b.rating || 0) - (a.rating || 0))
      .slice(0, 6);

    // Step 2: Get details for each hotel
    const hotelPromises = topHotels.map(async (place: any) => {
      try {
        const detailsUrl = new URL('https://maps.googleapis.com/maps/api/place/details/json');
        detailsUrl.searchParams.append('place_id', place.place_id);
        detailsUrl.searchParams.append('fields', 'name,rating,photos,formatted_address,price_level,user_ratings_total,types,opening_hours');
        detailsUrl.searchParams.append('key', GOOGLE_API_KEY);

        const detailsResponse = await fetch(detailsUrl.toString());
        if (!detailsResponse.ok) {
          console.error(`Failed to get details for ${place.name}`);
          return null;
        }

        const detailsData = await detailsResponse.json();
        const hotelDetails = detailsData.result;

        // Get photos
        const photos = hotelDetails.photos || [];
        const photoUrls = photos.slice(0, 5).map((photo: any) => {
          return `https://maps.googleapis.com/maps/api/place/photo?maxwidth=1200&photo_reference=${photo.photo_reference}&key=${GOOGLE_API_KEY}`;
        });

        // Estimate price based on price_level (0-4 scale from Google)
        const priceLevel = hotelDetails.price_level || 2;
        const basePricePerNight = maxPricePerNight * 0.5; // Start at 50% of budget
        const estimatedPrice = (basePricePerNight * (0.5 + priceLevel * 0.25)).toFixed(2);

        // Map price level to stars
        const stars = Math.min(5, Math.max(2, priceLevel + 1));

        // Generate amenities based on price level
        const amenities = [];
        if (priceLevel >= 3) {
          amenities.push('Free WiFi', 'Restaurant', 'Fitness Center', 'Room Service', 'Air Conditioning', 'Mini Bar', 'Spa', 'Concierge');
        } else if (priceLevel >= 2) {
          amenities.push('Free WiFi', 'Restaurant', 'Fitness Center', 'Room Service', 'Air Conditioning', 'Mini Bar');
        } else if (priceLevel >= 1) {
          amenities.push('Free WiFi', 'Restaurant', 'Air Conditioning', 'Room Service');
        } else {
          amenities.push('Free WiFi', 'Air Conditioning');
        }

        // Generate description based on rating and price level
        const descriptions = {
          5: 'Exceptional luxury hotel with world-class amenities and unparalleled service.',
          4: 'Luxurious hotel with premium facilities and excellent service standards.',
          3: 'Comfortable and modern hotel offering great value and quality service.',
          2: 'Clean and affordable accommodation with essential amenities.',
        };

        const description = descriptions[stars as keyof typeof descriptions] || descriptions[3];

        return {
          hotel: {
            name: hotelDetails.name,
            cityCode: cityCode,
            placeId: place.place_id,
          },
          offers: [
            {
              price: {
                total: estimatedPrice,
                currency: 'GBP',
              },
              room: {
                typeEstimated: {
                  category: priceLevel >= 3 ? 'Deluxe Room' : priceLevel >= 2 ? 'Superior Room' : priceLevel >= 1 ? 'Standard Room' : 'Economy Room',
                },
              },
            },
          ],
          amenities,
          stars,
          description,
          guestRating: hotelDetails.rating || 4.0,
          location: hotelDetails.formatted_address || cityName,
          distanceFromCenter: priceLevel >= 3 ? '0.3 km from center' : priceLevel >= 2 ? '0.8 km from center' : '2.0 km from center',
          checkIn: '15:00',
          checkOut: '11:00',
          breakfastIncluded: priceLevel >= 2,
          cancellationPolicy: priceLevel >= 3 ? 'Free cancellation up to 24 hours before check-in' : priceLevel >= 2 ? 'Free cancellation up to 48 hours before check-in' : 'Non-refundable',
          imageUrl: photoUrls[0] || '',
          imageUrls: photoUrls,
          totalReviews: hotelDetails.user_ratings_total || 0,
        };
      } catch (error) {
        console.error(`Error processing hotel ${place.name}:`, error);
        return null;
      }
    });

    const hotels = (await Promise.all(hotelPromises)).filter(h => h !== null);
    
    console.log(`Returning ${hotels.length} hotels from Google Places for ${cityName}`);
    
    if (hotels.length === 0) {
      return getFallbackHotels(cityName, cityCode);
    }

    return hotels.slice(0, 3);
  } catch (error) {
    console.error(`Error searching Google Places hotels for ${cityName}:`, error);
    return getFallbackHotels(cityName, cityCode);
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { destination, budget, origin = 'LON', departureDate: userDepartureDate, returnDate: userReturnDate } = await req.json();

    console.log('Fetching travel options for:', { destination, budget, origin, departureDate: userDepartureDate, returnDate: userReturnDate });

    const accessToken = await getAccessToken();
    
    // Map destinations to IATA codes and city codes
    const destinationMap: Record<string, { iata: string; cityCode: string }> = {
      'Santorini': { iata: 'JTR', cityCode: 'JTR' },
      'Reykjavik': { iata: 'KEF', cityCode: 'REK' },
      'Prague': { iata: 'PRG', cityCode: 'PRG' },
      'Lisbon': { iata: 'LIS', cityCode: 'LIS' },
      'Barcelona': { iata: 'BCN', cityCode: 'BCN' },
      'Rome': { iata: 'FCO', cityCode: 'ROM' },
      'Amsterdam': { iata: 'AMS', cityCode: 'AMS' },
      'Budapest': { iata: 'BUD', cityCode: 'BUD' },
      'Seville': { iata: 'SVQ', cityCode: 'SVQ' },
      'Vienna': { iata: 'VIE', cityCode: 'VIE' },
      'Edinburgh': { iata: 'EDI', cityCode: 'EDI' },
      'Copenhagen': { iata: 'CPH', cityCode: 'CPH' },
      'Dublin': { iata: 'DUB', cityCode: 'DUB' },
      'Istanbul': { iata: 'IST', cityCode: 'IST' },
      'Paris': { iata: 'CDG', cityCode: 'PAR' },
      'London': { iata: 'LHR', cityCode: 'LON' },
      'Berlin': { iata: 'BER', cityCode: 'BER' },
      'Stockholm': { iata: 'ARN', cityCode: 'STO' },
      'Porto': { iata: 'OPO', cityCode: 'OPO' },
      'Krakow': { iata: 'KRK', cityCode: 'KRK' },
      'Valencia': { iata: 'VLC', cityCode: 'VLC' },
      'Athens': { iata: 'ATH', cityCode: 'ATH' },
    };

    const destInfo = destinationMap[destination];
    if (!destInfo) {
      throw new Error('Destination not found');
    }

    // Get departure and return dates from user input or defaults
    let departureDate: Date;
    let returnDate: Date;
    
    if (userDepartureDate) {
      departureDate = new Date(userDepartureDate);
    } else {
      departureDate = new Date();
      departureDate.setDate(departureDate.getDate() + 7);
    }
    
    if (userReturnDate) {
      returnDate = new Date(userReturnDate);
    } else {
      returnDate = new Date(departureDate);
      returnDate.setDate(returnDate.getDate() + 7);
    }
    
    const departureDateStr = departureDate.toISOString().split('T')[0];
    const returnDateStr = returnDate.toISOString().split('T')[0];

    // Allocate budget: 40% for flights, 60% for accommodation
    const flightBudget = budget * 0.4;
    const hotelBudget = budget * 0.6;

    // Search for flights from specified origin
    const flights = await searchFlights(
      accessToken,
      origin,
      destInfo.iata,
      departureDateStr,
      returnDateStr,
      flightBudget
    );

    // Search for hotels using Google Places API
    const hotels = await searchHotelsGooglePlaces(
      destination,
      destInfo.cityCode,
      hotelBudget / 7 // Per night for 7 nights
    );

    // Fetch weather data for the destination
    const weather = await getWeatherData(destination);

    // Hotels already have images from Google Places API
    const hotelsWithImages = hotels.slice(0, 3).map(hotel => ({
      ...hotel,
      amenities: hotel.amenities || ['Free WiFi', 'Air Conditioning']
    }));

    // Deduplicate flights based on unique characteristics
    const uniqueFlights = flights.reduce((acc: FlightOffer[], flight) => {
      const flightKey = `${flight.itineraries[0].segments[0].departure.iataCode}-${flight.itineraries[0].segments[flight.itineraries[0].segments.length - 1].arrival.iataCode}-${flight.itineraries[0].segments[0].departure.at}-${flight.price.total}`;
      const isDuplicate = acc.some(f => {
        const existingKey = `${f.itineraries[0].segments[0].departure.iataCode}-${f.itineraries[0].segments[f.itineraries[0].segments.length - 1].arrival.iataCode}-${f.itineraries[0].segments[0].departure.at}-${f.price.total}`;
        return existingKey === flightKey;
      });
      if (!isDuplicate) {
        acc.push(flight);
      }
      return acc;
    }, []);

    console.log(`Found ${uniqueFlights.length} unique flights and ${hotels.length} hotels`);

    // Enrich flights with airline names
    const flightsWithAirlines = await Promise.all(
      uniqueFlights.slice(0, 3).map(async (flight) => {
        const outboundCarrier = flight.itineraries[0]?.segments[0]?.carrierCode;
        const returnCarrier = flight.itineraries[1]?.segments[0]?.carrierCode;
        
        const [outboundAirline, returnAirline] = await Promise.all([
          getAirlineName(accessToken, outboundCarrier),
          getAirlineName(accessToken, returnCarrier)
        ]);

        return {
          ...flight,
          airlineNames: {
            outbound: outboundAirline,
            return: returnAirline
          }
        };
      })
    );

    return new Response(
      JSON.stringify({
        flights: flightsWithAirlines,
        hotels: hotelsWithImages,
        destination: destInfo,
        weather,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('Error in get-travel-options:', error);
    return new Response(
      JSON.stringify({ 
        error: error instanceof Error ? error.message : 'Unknown error',
        flights: [],
        hotels: [],
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
