import json
import random
from werkzeug.security import generate_password_hash
from models import db, User, Destination, Hotel, Restaurant, Review, Checklist, Notification

CORE_DESTINATIONS = [
    {
        "name": "Bali", "country": "Indonesia", "state": "Bali Province",
        "latitude": -8.4095, "longitude": 115.1889,
        "budget_category": "Budget", "climate": "Tropical",
        "travel_type": ["Beach", "Cultural", "Adventure", "Family"],
        "activities": ["Surfing at Kuta", "Temple Visit at Uluwatu", "Ubud Rice Terrace Trek", "Yoga Retreat"],
        "best_season": "April - October", "avg_rating": 4.8, "avg_cost": 45,
        "image_url": "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=800&q=80",
        "description": "An Indonesian paradise known for its forested volcanic mountains, iconic rice paddies, beaches and coral reefs.",
        "tags": ["beach", "tropical", "temple", "surfing", "spa", "bali"],
        "hotels": [
            {"name": "Ubud Hanging Gardens", "price": 180, "rating": 4.9, "luxury": True, "image": "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=400&q=80", "facilities": ["Infinity Pool", "Spa", "WiFi", "Jungle View"]},
            {"name": "Seminyak Beach Villa", "price": 85, "rating": 4.6, "luxury": False, "image": "https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=400&q=80", "facilities": ["Pool", "Beachfront", "AC", "Free Breakfast"]}
        ],
        "restaurants": [
            {"name": "Naughty Nuri's Ubud", "cuisine": "Balinese BBQ", "is_veg": False, "rating": 4.8, "price": "$$", "distance": 1.2},
            {"name": "Alchemy Vegan Cafe", "cuisine": "Organic / Raw Vegan", "is_veg": True, "rating": 4.7, "price": "$$", "distance": 0.8}
        ],
        "attractions": ["Uluwatu Temple", "Tegallalang Rice Terrace", "Sacred Monkey Forest", "Mount Batur", "Tanah Lot"]
    },
    {
        "name": "Santorini", "country": "Greece", "state": "Cyclades",
        "latitude": 36.3932, "longitude": 25.4615,
        "budget_category": "Luxury", "climate": "Mediterranean",
        "travel_type": ["Romantic", "Beach", "Luxury", "Cultural"],
        "activities": ["Oia Sunset Watching", "Caldera Boat Cruise", "Wine Tasting Tour", "Red Beach Sunbathing"],
        "best_season": "May - October", "avg_rating": 4.9, "avg_cost": 220,
        "image_url": "https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=800&q=80",
        "description": "One of the Cyclades islands in the Aegean Sea. It was devastated by a volcanic eruption in the 16th century BC, shaping its rugged landscape.",
        "tags": ["greece", "mediterranean", "luxury", "sunset", "island", "honeymoon"],
        "hotels": [
            {"name": "Grace Hotel Santorini", "price": 450, "rating": 5.0, "luxury": True, "image": "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=400&q=80", "facilities": ["Caldera View", "Private Plunge Pool", "Fine Dining"]},
            {"name": "Oia Sunset Suites", "price": 190, "rating": 4.7, "luxury": False, "image": "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=400&q=80", "facilities": ["Jacuzzi", "Balcony", "Free WiFi"]}
        ],
        "restaurants": [
            {"name": "Metaxi Mas", "cuisine": "Greek / Mediterranean", "is_veg": True, "rating": 4.9, "price": "$$$", "distance": 2.1},
            {"name": "Ammoudi Fish Tavern", "cuisine": "Seafood", "is_veg": False, "rating": 4.8, "price": "$$$", "distance": 0.5}
        ],
        "attractions": ["Oia Castle", "Akrotiri Ruins", "Red Beach", "Fira Town", "Profitis Ilias Monastery"]
    },
    {
        "name": "Kyoto", "country": "Japan", "state": "Kansai",
        "latitude": 35.0116, "longitude": 135.7681,
        "budget_category": "Mid-Range", "climate": "Temperate",
        "travel_type": ["Cultural", "Historical", "Family", "Photography"],
        "activities": ["Fushimi Inari Torii Gates Walk", "Arashiyama Bamboo Grove", "Kinkaku-ji Golden Pavilion", "Traditional Tea Ceremony"],
        "best_season": "March - May & Oct - Nov", "avg_rating": 4.9, "avg_cost": 110,
        "image_url": "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=800&q=80",
        "description": "Famous for its numerous classical Buddhist temples, gardens, imperial palaces, Shinto shrines and traditional wooden houses.",
        "tags": ["japan", "kyoto", "temple", "cherry blossom", "culture", "historical"],
        "hotels": [
            {"name": "Hoshinoya Kyoto", "price": 380, "rating": 4.9, "luxury": True, "image": "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=400&q=80", "facilities": ["Ryokan Experience", "River View", "Onsen Bath"]},
            {"name": "Kyoto Central Inn", "price": 75, "rating": 4.5, "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=400&q=80", "facilities": ["City Center", "WiFi", "Tea Maker"]}
        ],
        "restaurants": [
            {"name": "Gion Karyo", "cuisine": "Japanese Kaiseki", "is_veg": True, "rating": 4.9, "price": "$$$", "distance": 0.6},
            {"name": "Menbaka Fire Ramen", "cuisine": "Ramen", "is_veg": False, "rating": 4.7, "price": "$$", "distance": 1.4}
        ],
        "attractions": ["Fushimi Inari Shrine", "Arashiyama Bamboo Forest", "Kinkaku-ji", "Gion District", "Kiyomizu-dera"]
    },
    {
        "name": "Swiss Alps (Zermatt)", "country": "Switzerland", "state": "Valais",
        "latitude": 45.9765, "longitude": 7.7491,
        "budget_category": "Luxury", "climate": "Cold",
        "travel_type": ["Mountain", "Adventure", "Luxury", "Skiing"],
        "activities": ["Matterhorn Skiing", "Gornergrat Railway Ride", "Alpine Hiking", "Fondue Dining"],
        "best_season": "December - April & July - September", "avg_rating": 4.95, "avg_cost": 280,
        "image_url": "https://images.unsplash.com/photo-1530122037265-a5f1f91d3b99?auto=format&fit=crop&w=800&q=80",
        "description": "Car-free village at the foot of the iconic Matterhorn peak. World-renowned for skiing, climbing and hiking.",
        "tags": ["switzerland", "alps", "matterhorn", "ski", "snow", "mountain"],
        "hotels": [
            {"name": "Omnia Zermatt", "price": 520, "rating": 5.0, "luxury": True, "image": "https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&w=400&q=80", "facilities": ["Indoor Pool", "Matterhorn View", "Spa"]},
            {"name": "Alpine Lodge Zermatt", "price": 160, "rating": 4.6, "luxury": False, "image": "https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?auto=format&fit=crop&w=400&q=80", "facilities": ["Sauna", "Ski Storage", "Breakfast"]}
        ],
        "restaurants": [
            {"name": "Chez Vrony", "cuisine": "Swiss / Alpine", "is_veg": True, "rating": 4.9, "price": "$$$$", "distance": 1.8},
            {"name": "Whymper-Stube", "cuisine": "Fondue & Raclette", "is_veg": True, "rating": 4.8, "price": "$$$", "distance": 0.4}
        ],
        "attractions": ["Matterhorn Glacier Paradise", "Gornergrat Bahn", "Five Lakes Trail", "Zermatt Village", "Sunnegga"]
    },
    {
        "name": "Amalfi Coast", "country": "Italy", "state": "Campania",
        "latitude": 40.634, "longitude": 14.6027,
        "budget_category": "Luxury", "climate": "Mediterranean",
        "travel_type": ["Beach", "Luxury", "Cultural", "Photography"],
        "activities": ["Positano Cliffside Drive", "Path of the Gods Hike", "Limoncello Tasting", "Boat Tour to Capri"],
        "best_season": "May - September", "avg_rating": 4.85, "avg_cost": 240,
        "image_url": "https://images.unsplash.com/photo-1533105079780-92b9be482077?auto=format&fit=crop&w=800&q=80",
        "description": "50-kilometer stretch of coastline along the southern edge of Italy’s Sorrento Peninsula, famous for dramatic cliffs and colorful coastal towns.",
        "tags": ["italy", "amalfi", "positano", "coast", "luxury", "sea"],
        "hotels": [
            {"name": "Le Sirenuse Positano", "price": 600, "rating": 5.0, "luxury": True, "image": "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=400&q=80", "facilities": ["Sea View", "Michelin Dining", "Pool"]},
            {"name": "Hotel Residence Amalfi", "price": 140, "rating": 4.6, "luxury": False, "image": "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=400&q=80", "facilities": ["Balcony", "Free WiFi", "Central"]}
        ],
        "restaurants": [
            {"name": "Ristorante La Sponda", "cuisine": "Italian / Seafood", "is_veg": False, "rating": 4.9, "price": "$$$$", "distance": 0.3},
            {"name": "Trattoria Da Gemma", "cuisine": "Traditional Italian", "is_veg": True, "rating": 4.7, "price": "$$$", "distance": 0.7}
        ],
        "attractions": ["Positano Beach", "Ravello Gardens", "Path of the Gods", "Amalfi Cathedral", "Emerald Grotto"]
    },
    {
        "name": "Manali & Solang Valley", "country": "India", "state": "Himachal Pradesh",
        "latitude": 32.2432, "longitude": 77.1892,
        "budget_category": "Budget", "climate": "Cold",
        "travel_type": ["Hill Station", "Adventure", "Family", "Solo"],
        "activities": ["Paragliding in Solang", "Rohtang Pass Snow Tour", "Old Manali Cafe Hopping", "Hadimba Temple Visit"],
        "best_season": "October - June", "avg_rating": 4.7, "avg_cost": 35,
        "image_url": "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=800&q=80",
        "description": "High-altitude Himalayan resort town known as a hub for skiing in Solang Valley and trekking in Parvati Valley.",
        "tags": ["india", "manali", "himalayas", "snow", "adventure", "hill station"],
        "hotels": [
            {"name": "The Himalayan Resort", "price": 110, "rating": 4.8, "luxury": True, "image": "https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=400&q=80", "facilities": ["Castle Architecture", "Pool", "Fireplace"]},
            {"name": "Solang Valley Cottages", "price": 40, "rating": 4.4, "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=400&q=80", "facilities": ["Mountain View", "Geyser", "Bonfire"]}
        ],
        "restaurants": [
            {"name": "Cafe 1947", "cuisine": "Italian / Continental", "is_veg": True, "rating": 4.8, "price": "$$", "distance": 0.5},
            {"name": "Johnson's Cafe", "cuisine": "Trout & North Indian", "is_veg": False, "rating": 4.7, "price": "$$", "distance": 0.9}
        ],
        "attractions": ["Solang Valley", "Rohtang Pass", "Hadimba Temple", "Jogini Waterfalls", "Atal Tunnel"]
    },
    {
        "name": "Maui & Honolulu", "country": "USA", "state": "Hawaii",
        "latitude": 20.7984, "longitude": -156.3319,
        "budget_category": "Luxury", "climate": "Tropical",
        "travel_type": ["Beach", "Adventure", "Family", "Luxury"],
        "activities": ["Road to Hana Drive", "Snorkeling at Molokini Crater", "Haleakala Sunrise", "Luau Feast"],
        "best_season": "All Year", "avg_rating": 4.9, "avg_cost": 260,
        "image_url": "https://images.unsplash.com/photo-1542259009477-d625272157b7?auto=format&fit=crop&w=800&q=80",
        "description": "Hawaiian island famous for its world-beating beaches, sacred Iao Valley, and migrating humpback whales.",
        "tags": ["hawaii", "maui", "beach", "volcano", "surfing", "usa"],
        "hotels": [
            {"name": "Four Seasons Resort Maui", "price": 750, "rating": 5.0, "luxury": True, "image": "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=400&q=80", "facilities": ["Beachfront", "Adult Pool", "Cabanas"]},
            {"name": "Maui Beach Hotel", "price": 170, "rating": 4.5, "luxury": False, "image": "https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?auto=format&fit=crop&w=400&q=80", "facilities": ["Oceanview", "Pool", "WiFi"]}
        ],
        "restaurants": [
            {"name": "Mama's Fish House", "cuisine": "Hawaiian Seafood", "is_veg": False, "rating": 4.9, "price": "$$$$", "distance": 4.1},
            {"name": "Monkeypod Kitchen", "cuisine": "Farm-to-Table American", "is_veg": True, "rating": 4.7, "price": "$$$", "distance": 1.2}
        ],
        "attractions": ["Haleakala National Park", "Road to Hana", "Kaanapali Beach", "Molokini Crater", "Iao Valley"]
    },
    {
        "name": "Cape Town", "country": "South Africa", "state": "Western Cape",
        "latitude": -33.9249, "longitude": 18.4241,
        "budget_category": "Mid-Range", "climate": "Mediterranean",
        "travel_type": ["Adventure", "Beach", "Wildlife", "Cultural"],
        "activities": ["Table Mountain Cable Car", "Boulders Beach Penguins", "Cape Point Tour", "Stellenbosch Wine Tasting"],
        "best_season": "November - March", "avg_rating": 4.8, "avg_cost": 85,
        "image_url": "https://images.unsplash.com/photo-1580618672591-eb180b1a973f?auto=format&fit=crop&w=800&q=80",
        "description": "Port city on South Africa’s southwest coast, dominated by the flat-topped Table Mountain and Cape Peninsula.",
        "tags": ["south africa", "cape town", "penguins", "safari", "table mountain", "beach"],
        "hotels": [
            {"name": "The Silo Hotel", "price": 420, "rating": 4.9, "luxury": True, "image": "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=400&q=80", "facilities": ["Rooftop Pool", "Harbor View", "Art Gallery"]},
            {"name": "V&A Waterfront Lodge", "price": 95, "rating": 4.6, "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=400&q=80", "facilities": ["Waterfront", "WiFi", "Bar"]}
        ],
        "restaurants": [
            {"name": "The Test Kitchen", "cuisine": "Contemporary African", "is_veg": True, "rating": 4.9, "price": "$$$$", "distance": 2.5},
            {"name": "Kloof Street House", "cuisine": "Brasserie & Cocktails", "is_veg": True, "rating": 4.8, "price": "$$$", "distance": 0.8}
        ],
        "attractions": ["Table Mountain", "Robben Island", "Boulders Beach", "Kirstenbosch Botanical Gardens", "Cape of Good Hope"]
    }
]

GLOBAL_REGIONS = [
    ("Phuket", "Thailand", "Southern Thailand", 7.8804, 98.3923, "Budget", "Tropical", ["Beach", "Nightlife", "Adventure"], 40, "November - April"),
    ("Paris", "France", "Île-de-France", 48.8566, 2.3522, "Luxury", "Temperate", ["Cultural", "Historical", "Luxury"], 190, "April - October"),
    ("Dubai", "UAE", "Dubai", 25.2048, 55.2708, "Luxury", "Desert", ["Luxury", "Shopping", "Family"], 210, "November - March"),
    ("Machu Picchu", "Peru", "Cusco", -13.1631, -72.545, "Mid-Range", "Temperate", ["Adventure", "Historical", "Mountain"], 90, "May - October"),
    ("Barcelona", "Spain", "Catalonia", 41.3851, 2.1734, "Mid-Range", "Mediterranean", ["Cultural", "Beach", "Nightlife"], 120, "May - October"),
    ("Reykjavik", "Iceland", "Capital Region", 64.1466, -21.9426, "Luxury", "Cold", ["Adventure", "Nature", "Northern Lights"], 230, "September - April"),
    ("Kerala Backwaters", "India", "Kerala", 9.4981, 76.3388, "Budget", "Tropical", ["Nature", "Family", "Relaxation"], 40, "September - March"),
    ("Queenstown", "New Zealand", "Otago", -45.0312, 168.6626, "Mid-Range", "Temperate", ["Adventure", "Mountain", "Nature"], 140, "December - February & June - August"),
    ("Vancouver", "Canada", "British Columbia", 49.2827, -123.1207, "Mid-Range", "Temperate", ["Nature", "Mountain", "Family"], 130, "May - September"),
    ("Rome", "Italy", "Lazio", 41.9028, 12.4964, "Mid-Range", "Mediterranean", ["Historical", "Cultural", "Food"], 150, "April - October")
]

def seed_database():
    db.create_all()

    # 1. Create Default Users if not exists
    if not User.query.filter_by(username='demo_user').first():
        user = User(
            username='demo_user',
            email='user@tripdna.com',
            password_hash=generate_password_hash('password123'),
            role='user',
            age=28,
            gender='Female',
            country='United States',
            budget_pref='Moderate',
            travel_style='Couple',
            climate_pref='Tropical',
            profile_pic='https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=400&q=80'
        )
        db.session.add(user)

    if not User.query.filter_by(username='admin').first():
        admin = User(
            username='admin',
            email='admin@tripdna.com',
            password_hash=generate_password_hash('admin123'),
            role='admin',
            age=35,
            gender='Male',
            country='Global',
            budget_pref='Luxury',
            travel_style='Solo',
            profile_pic='https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=400&q=80'
        )
        db.session.add(admin)

    db.session.commit()

    # 2. Seed Destinations
    if Destination.query.count() < 10:
        created_count = 0

        # Seed Core Destinations
        for core in CORE_DESTINATIONS:
            dest = Destination(
                name=core['name'],
                country=core['country'],
                state=core['state'],
                latitude=core['latitude'],
                longitude=core['longitude'],
                budget_category=core['budget_category'],
                climate=core['climate'],
                travel_type=', '.join(core['travel_type']),
                activities=json.dumps(core['activities']),
                hotels_data=json.dumps(core['hotels']),
                restaurants_data=json.dumps(core['restaurants']),
                nearby_attractions=json.dumps(core['attractions']),
                best_season=core['best_season'],
                avg_rating=core['avg_rating'],
                avg_cost=core['avg_cost'],
                image_url=core['image_url'],
                description=core['description'],
                tags=','.join(core['tags'])
            )
            db.session.add(dest)
            created_count += 1

        db.session.commit()

        # Seed Global Regions
        for g in GLOBAL_REGIONS:
            name, country, state, lat, lng, budget, climate, t_types, cost, season = g
            dest = Destination(
                name=name,
                country=country,
                state=state,
                latitude=lat,
                longitude=lng,
                budget_category=budget,
                climate=climate,
                travel_type=', '.join(t_types),
                activities=json.dumps([f"Explore {name} Old Town", f"Local Food Tour in {name}", f"Sunset Photography", "Sightseeing Trek"]),
                hotels_data=json.dumps([
                    {"name": f"Grand {name} Hotel", "price": cost * 1.5, "rating": 4.8, "luxury": True, "image": "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=400&q=80", "facilities": ["Pool", "Spa", "WiFi"]},
                    {"name": f"{name} Travelers Stay", "price": cost * 0.7, "rating": 4.4, "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=400&q=80", "facilities": ["WiFi", "Breakfast"]}
                ]),
                restaurants_data=json.dumps([
                    {"name": f"{name} Bistro", "cuisine": "International", "is_veg": True, "rating": 4.7, "price": "$$", "distance": 0.5},
                    {"name": f"La {name} Gourmet", "cuisine": "Local Fusion", "is_veg": False, "rating": 4.9, "price": "$$$", "distance": 1.1}
                ]),
                nearby_attractions=json.dumps([f"{name} Museum", f"{name} Central Park", f"{name} Viewpoint"]),
                best_season=season,
                avg_rating=round(random.uniform(4.5, 4.95), 2),
                avg_cost=cost,
                image_url=f"https://images.unsplash.com/photo-{random.choice(['1507525428034-b723cf961d3e', '1512343879784-a960bf40e7f2', '1476514525535-ce74f458177d'])}?auto=format&fit=crop&w=800&q=80",
                description=f"Discover the breathtaking sights, rich heritage and top experiences in {name}, {country}.",
                tags=f"{name.lower()},{country.lower()},{climate.lower()},{budget.lower()}"
            )
            db.session.add(dest)
            created_count += 1

        db.session.commit()

        # Generate Procedural Destinations up to 1,000+ entries
        prefixes = ["Lower", "Upper", "North", "South", "East", "West", "Grand", "Port", "Mount", "Valley", "Isle of", "New", "Saint", "Lake", "Cape"]
        suffixes = ["Bay", "Cove", "Peak", "Haven", "Springs", "Fords", "Ridge", "Bluff", "Shores", "Pines", "Pass", "Dunes", "Ville", "Gorge"]
        countries_pool = [
            ("India", ["Goa", "Rajasthan", "Uttarakhand", "Himachal", "Sikkim", "Ladakh", "Karnataka"]),
            ("Japan", ["Hokkaido", "Okinawa", "Osaka", "Nagano", "Hiroshima"]),
            ("Italy", ["Tuscany", "Sicily", "Sardinia", "Veneto", "Lombardy"]),
            ("Spain", ["Andalusia", "Balearic Islands", "Canary Islands", "Galicia"]),
            ("USA", ["California", "Colorado", "Florida", "Arizona", "Oregon"]),
            ("Australia", ["Queensland", "New South Wales", "Victoria", "Tasmania"]),
            ("France", ["Provence", "Normandy", "French Riviera", "Corsica"]),
            ("Thailand", ["Chiang Mai", "Krabi", "Koh Samui", "Pattaya"]),
            ("Greece", ["Mykonos", "Crete", "Rhodes", "Corfu"]),
            ("Brazil", ["Rio de Janeiro", "Bahia", "Amazonas", "Florianopolis"])
        ]
        climates_pool = ["Tropical", "Cold", "Temperate", "Desert", "Mediterranean"]
        budgets_pool = ["Budget", "Mid-Range", "Luxury"]
        types_pool = ["Beach", "Mountain", "Cultural", "Adventure", "Historical", "Luxury", "Family"]

        for i in range(created_count, 1020):
            country, states = random.choice(countries_pool)
            state = random.choice(states)
            pfx = random.choice(prefixes)
            sfx = random.choice(suffixes)
            name = f"{pfx} {sfx}"
            lat = round(random.uniform(-50.0, 65.0), 4)
            lng = round(random.uniform(-120.0, 140.0), 4)
            budget = random.choice(budgets_pool)
            climate = random.choice(climates_pool)
            t_types = random.sample(types_pool, k=random.randint(2, 4))
            cost = random.randint(30, 300)

            dest = Destination(
                name=f"{name} ({state})",
                country=country,
                state=state,
                latitude=lat,
                longitude=lng,
                budget_category=budget,
                climate=climate,
                travel_type=', '.join(t_types),
                activities=json.dumps([f"{t_types[0]} Tour", f"Scenic Hike in {name}", "Local Craft Market", "Sunset Viewpoint"]),
                hotels_data=json.dumps([
                    {"name": f"{name} Resort & Spa", "price": cost * 1.4, "rating": 4.8, "luxury": True, "image": "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=400&q=80", "facilities": ["Pool", "Spa", "WiFi"]},
                    {"name": f"{name} Inn", "price": cost * 0.7, "rating": 4.3, "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=400&q=80", "facilities": ["WiFi", "Parking"]}
                ]),
                restaurants_data=json.dumps([
                    {"name": f"{name} Diner", "cuisine": "Local & Continental", "is_veg": True, "rating": 4.6, "price": "$$", "distance": 0.8}
                ]),
                nearby_attractions=json.dumps([f"{name} Waterfall", f"{name} Heritage Site"]),
                best_season="October - April",
                avg_rating=round(random.uniform(4.2, 4.9), 2),
                avg_cost=cost,
                image_url="https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80",
                description=f"A picturesque destination in {state}, {country} offering incredible {climate.lower()} landscapes and {', '.join(t_types)} experiences.",
                tags=f"{name.lower()},{country.lower()},{climate.lower()},{budget.lower()}"
            )
            db.session.add(dest)

        db.session.commit()
        print(f"Successfully seeded {Destination.query.count()} destinations!")
