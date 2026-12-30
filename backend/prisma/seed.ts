import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const REFERENCE_CITIES = [
  { city: 'Vijayawada', state: 'Andhra Pradesh', locality: 'Central', latitude: 16.5062, longitude: 80.648 },
  { city: 'Guntur', state: 'Andhra Pradesh', locality: 'Central', latitude: 16.3067, longitude: 80.4365 },
  { city: 'Amaravati', state: 'Andhra Pradesh', locality: 'Central', latitude: 16.5131, longitude: 80.5165 },
  { city: 'Visakhapatnam', state: 'Andhra Pradesh', locality: 'Central', latitude: 17.6868, longitude: 83.2185 },
  { city: 'Hyderabad', state: 'Telangana', locality: 'Central', latitude: 17.385, longitude: 78.4867 },
  { city: 'Bengaluru', state: 'Karnataka', locality: 'Central', latitude: 12.9716, longitude: 77.5946 },
  { city: 'Chennai', state: 'Tamil Nadu', locality: 'Central', latitude: 13.0827, longitude: 80.2707 },
  { city: 'Mumbai', state: 'Maharashtra', locality: 'Central', latitude: 19.076, longitude: 72.8777 },
  { city: 'Pune', state: 'Maharashtra', locality: 'Central', latitude: 18.5204, longitude: 73.8567 },
  { city: 'Delhi', state: 'Delhi NCR', locality: 'Central', latitude: 28.6139, longitude: 77.209 },
];

const REFERENCE_AMENITIES = [
  { name: 'Parking', slug: 'parking', icon: 'car', category: 'Essential' },
  { name: 'Swimming Pool', slug: 'swimming-pool', icon: 'waves', category: 'Lifestyle' },
  { name: 'Gym', slug: 'gym', icon: 'dumbbell', category: 'Fitness' },
  { name: 'Security', slug: 'security', icon: 'shield', category: 'Safety' },
  { name: 'Lift', slug: 'lift', icon: 'arrow-up-down', category: 'Building' },
  { name: 'Power Backup', slug: 'power-backup', icon: 'zap', category: 'Essential' },
  { name: 'Garden', slug: 'garden', icon: 'trees', category: 'Lifestyle' },
  { name: 'CCTV', slug: 'cctv', icon: 'camera', category: 'Safety' },
  { name: 'Clubhouse', slug: 'clubhouse', icon: 'building', category: 'Lifestyle' },
  { name: 'Water Supply', slug: 'water-supply', icon: 'droplets', category: 'Essential' },
  { name: "Children's Play Area", slug: 'childrens-play-area', icon: 'smile', category: 'Family' },
  { name: 'Visitor Parking', slug: 'visitor-parking', icon: 'parking-circle', category: 'Essential' },
];

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Development seed script must not run in production.');
  }

  for (const loc of REFERENCE_CITIES) {
    await prisma.location.upsert({
      where: {
        city_locality: {
          city: loc.city,
          locality: loc.locality,
        },
      },
      update: {
        state: loc.state,
        latitude: loc.latitude,
        longitude: loc.longitude,
        isActive: true,
      },
      create: loc,
    });
  }

  for (const amenity of REFERENCE_AMENITIES) {
    await prisma.amenity.upsert({
      where: { slug: amenity.slug },
      update: {
        name: amenity.name,
        icon: amenity.icon,
        category: amenity.category,
        isActive: true,
      },
      create: amenity,
    });
  }

  console.info(
    `Seeded ${REFERENCE_CITIES.length} reference cities and ${REFERENCE_AMENITIES.length} amenities.`,
  );
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
