import type { CalculationMethodName } from '../types';

export interface OfflineCityEntry {
  city: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
  recommendedMethod: CalculationMethodName;
}

export const OFFLINE_CITIES: OfflineCityEntry[] = [
  { city: 'Chennai', region: 'Tamil Nadu', country: 'India', latitude: 13.0827, longitude: 80.2707, timezone: 'Asia/Kolkata', recommendedMethod: 'Karachi' },
  { city: 'Madurai', region: 'Tamil Nadu', country: 'India', latitude: 9.9252, longitude: 78.1198, timezone: 'Asia/Kolkata', recommendedMethod: 'Karachi' },
  { city: 'Coimbatore', region: 'Tamil Nadu', country: 'India', latitude: 11.0168, longitude: 76.9558, timezone: 'Asia/Kolkata', recommendedMethod: 'Karachi' },
  { city: 'Tiruchirappalli', region: 'Tamil Nadu', country: 'India', latitude: 10.7905, longitude: 78.7047, timezone: 'Asia/Kolkata', recommendedMethod: 'Karachi' },
  { city: 'Tirunelveli', region: 'Tamil Nadu', country: 'India', latitude: 8.7139, longitude: 77.7567, timezone: 'Asia/Kolkata', recommendedMethod: 'Karachi' },
  { city: 'Bengaluru', region: 'Karnataka', country: 'India', latitude: 12.9716, longitude: 77.5946, timezone: 'Asia/Kolkata', recommendedMethod: 'Karachi' },
  { city: 'Hyderabad', region: 'Telangana', country: 'India', latitude: 17.385, longitude: 78.4867, timezone: 'Asia/Kolkata', recommendedMethod: 'Karachi' },
  { city: 'Mumbai', region: 'Maharashtra', country: 'India', latitude: 19.076, longitude: 72.8777, timezone: 'Asia/Kolkata', recommendedMethod: 'Karachi' },
  { city: 'New Delhi', region: 'Delhi', country: 'India', latitude: 28.6139, longitude: 77.209, timezone: 'Asia/Kolkata', recommendedMethod: 'Karachi' },
  { city: 'Kolkata', region: 'West Bengal', country: 'India', latitude: 22.5726, longitude: 88.3639, timezone: 'Asia/Kolkata', recommendedMethod: 'Karachi' },
  { city: 'Kochi', region: 'Kerala', country: 'India', latitude: 9.9312, longitude: 76.2673, timezone: 'Asia/Kolkata', recommendedMethod: 'Karachi' },
  { city: 'Colombo', region: 'Western', country: 'Sri Lanka', latitude: 6.9271, longitude: 79.8612, timezone: 'Asia/Colombo', recommendedMethod: 'Karachi' },
  { city: 'Karachi', region: 'Sindh', country: 'Pakistan', latitude: 24.8607, longitude: 67.0011, timezone: 'Asia/Karachi', recommendedMethod: 'Karachi' },
  { city: 'Lahore', region: 'Punjab', country: 'Pakistan', latitude: 31.5204, longitude: 74.3587, timezone: 'Asia/Karachi', recommendedMethod: 'Karachi' },
  { city: 'Islamabad', region: 'ICT', country: 'Pakistan', latitude: 33.6844, longitude: 73.0479, timezone: 'Asia/Karachi', recommendedMethod: 'Karachi' },
  { city: 'Dhaka', region: 'Dhaka', country: 'Bangladesh', latitude: 23.8103, longitude: 90.4125, timezone: 'Asia/Dhaka', recommendedMethod: 'Karachi' },
  { city: 'Makkah', region: 'Makkah', country: 'Saudi Arabia', latitude: 21.4225, longitude: 39.8262, timezone: 'Asia/Riyadh', recommendedMethod: 'UmmAlQura' },
  { city: 'Madinah', region: 'Madinah', country: 'Saudi Arabia', latitude: 24.5247, longitude: 39.5692, timezone: 'Asia/Riyadh', recommendedMethod: 'UmmAlQura' },
  { city: 'Riyadh', region: 'Riyadh', country: 'Saudi Arabia', latitude: 24.7136, longitude: 46.6753, timezone: 'Asia/Riyadh', recommendedMethod: 'UmmAlQura' },
  { city: 'Jeddah', region: 'Makkah', country: 'Saudi Arabia', latitude: 21.4858, longitude: 39.1925, timezone: 'Asia/Riyadh', recommendedMethod: 'UmmAlQura' },
  { city: 'Dubai', region: 'Dubai', country: 'UAE', latitude: 25.2048, longitude: 55.2708, timezone: 'Asia/Dubai', recommendedMethod: 'Dubai' },
  { city: 'Abu Dhabi', region: 'Abu Dhabi', country: 'UAE', latitude: 24.4539, longitude: 54.3773, timezone: 'Asia/Dubai', recommendedMethod: 'Dubai' },
  { city: 'Doha', region: 'Doha', country: 'Qatar', latitude: 25.2854, longitude: 51.531, timezone: 'Asia/Qatar', recommendedMethod: 'Qatar' },
  { city: 'Kuwait City', region: 'Al Asimah', country: 'Kuwait', latitude: 29.3759, longitude: 47.9774, timezone: 'Asia/Kuwait', recommendedMethod: 'Kuwait' },
  { city: 'Muscat', region: 'Muscat', country: 'Oman', latitude: 23.588, longitude: 58.3829, timezone: 'Asia/Muscat', recommendedMethod: 'UmmAlQura' },
  { city: 'Amman', region: 'Amman', country: 'Jordan', latitude: 31.9454, longitude: 35.9284, timezone: 'Asia/Amman', recommendedMethod: 'MuslimWorldLeague' },
  { city: 'Cairo', region: 'Cairo', country: 'Egypt', latitude: 30.0444, longitude: 31.2357, timezone: 'Africa/Cairo', recommendedMethod: 'Egyptian' },
  { city: 'Casablanca', region: 'Casablanca-Settat', country: 'Morocco', latitude: 33.5731, longitude: -7.5898, timezone: 'Africa/Casablanca', recommendedMethod: 'MuslimWorldLeague' },
  { city: 'Istanbul', region: 'Istanbul', country: 'Turkey', latitude: 41.0082, longitude: 28.9784, timezone: 'Europe/Istanbul', recommendedMethod: 'Turkey' },
  { city: 'Ankara', region: 'Ankara', country: 'Turkey', latitude: 39.9334, longitude: 32.8597, timezone: 'Europe/Istanbul', recommendedMethod: 'Turkey' },
  { city: 'Kuala Lumpur', region: 'Wilayah Persekutuan', country: 'Malaysia', latitude: 3.139, longitude: 101.6869, timezone: 'Asia/Kuala_Lumpur', recommendedMethod: 'Singapore' },
  { city: 'Singapore', region: 'Central', country: 'Singapore', latitude: 1.3521, longitude: 103.8198, timezone: 'Asia/Singapore', recommendedMethod: 'Singapore' },
  { city: 'Jakarta', region: 'Jakarta', country: 'Indonesia', latitude: -6.2088, longitude: 106.8456, timezone: 'Asia/Jakarta', recommendedMethod: 'Singapore' },
  { city: 'London', region: 'England', country: 'United Kingdom', latitude: 51.5072, longitude: -0.1276, timezone: 'Europe/London', recommendedMethod: 'MoonsightingCommittee' },
  { city: 'Birmingham', region: 'England', country: 'United Kingdom', latitude: 52.4862, longitude: -1.8904, timezone: 'Europe/London', recommendedMethod: 'MoonsightingCommittee' },
  { city: 'Paris', region: 'Île-de-France', country: 'France', latitude: 48.8566, longitude: 2.3522, timezone: 'Europe/Paris', recommendedMethod: 'MuslimWorldLeague' },
  { city: 'Berlin', region: 'Berlin', country: 'Germany', latitude: 52.52, longitude: 13.405, timezone: 'Europe/Berlin', recommendedMethod: 'MuslimWorldLeague' },
  { city: 'New York', region: 'New York', country: 'United States', latitude: 40.7128, longitude: -74.006, timezone: 'America/New_York', recommendedMethod: 'NorthAmerica' },
  { city: 'Chicago', region: 'Illinois', country: 'United States', latitude: 41.8781, longitude: -87.6298, timezone: 'America/Chicago', recommendedMethod: 'NorthAmerica' },
  { city: 'Houston', region: 'Texas', country: 'United States', latitude: 29.7604, longitude: -95.3698, timezone: 'America/Chicago', recommendedMethod: 'NorthAmerica' },
  { city: 'Los Angeles', region: 'California', country: 'United States', latitude: 34.0522, longitude: -118.2437, timezone: 'America/Los_Angeles', recommendedMethod: 'NorthAmerica' },
  { city: 'San Francisco', region: 'California', country: 'United States', latitude: 37.7749, longitude: -122.4194, timezone: 'America/Los_Angeles', recommendedMethod: 'NorthAmerica' },
  { city: 'Toronto', region: 'Ontario', country: 'Canada', latitude: 43.6532, longitude: -79.3832, timezone: 'America/Toronto', recommendedMethod: 'NorthAmerica' },
  { city: 'Sydney', region: 'New South Wales', country: 'Australia', latitude: -33.8688, longitude: 151.2093, timezone: 'Australia/Sydney', recommendedMethod: 'MuslimWorldLeague' },
  { city: 'Melbourne', region: 'Victoria', country: 'Australia', latitude: -37.8136, longitude: 144.9631, timezone: 'Australia/Melbourne', recommendedMethod: 'MuslimWorldLeague' },
  { city: 'Tokyo', region: 'Tokyo', country: 'Japan', latitude: 35.6762, longitude: 139.6503, timezone: 'Asia/Tokyo', recommendedMethod: 'MuslimWorldLeague' }
];

export function searchOfflineCities(query: string): OfflineCityEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return OFFLINE_CITIES.slice(0, 12);
  }
  return OFFLINE_CITIES.filter(
    (entry) =>
      entry.city.toLowerCase().includes(q) ||
      entry.region.toLowerCase().includes(q) ||
      entry.country.toLowerCase().includes(q) ||
      entry.timezone.toLowerCase().includes(q)
  ).slice(0, 20);
}
