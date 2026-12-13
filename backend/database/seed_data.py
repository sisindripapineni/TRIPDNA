import os
import json
from sqlalchemy import text, func, inspect
from werkzeug.security import generate_password_hash
from models import db, User, Destination, Review
from database.india_destinations_data import ALL_INDIA_DESTINATIONS

# Audited, real-world destinations with accurate geographic coordinates,
# climate classifications, seasonal windows, and destination-matched Unsplash URLs.
# Monetary amounts represent baseline daily estimates in USD (base_currency = 'USD').
# Synthetic ratings are intentionally omitted (avg_rating = None until real user reviews exist).

VERIFIED_DESTINATIONS = [
    {
        "name": "Bali", "country": "Indonesia", "state": "Bali Province",
        "latitude": -8.4095, "longitude": 115.1889,
        "budget_category": "Budget", "climate": "Tropical",
        "travel_type": ["Beach", "Cultural", "Adventure", "Family"],
        "activities": ["Surfing at Kuta Beach", "Uluwatu Cliff Temple", "Tegallalang Rice Terrace Walk", "Ubud Art Market"],
        "best_season": "April - October", "avg_cost": 65,
        "image_url": "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1000&q=80",
        "description": "Indonesian island famed for terraced emerald rice paddies in Ubud, volcanic peaks, coral reefs, and cliffside sea temples.",
        "tags": ["bali", "indonesia", "beach", "tropical", "temple", "surfing", "ubud"],
        "hotels": [
            {"name": "Hanging Gardens of Bali", "price": 240, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80", "facilities": ["Infinity Pool", "Spa", "WiFi", "Jungle View"]},
            {"name": "Seminyak Beach Boutique Stay", "price": 85, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=600&q=80", "facilities": ["Pool", "Beach Access", "AC", "Breakfast"]}
        ],
        "restaurants": [
            {"name": "Naughty Nuri's Ubud", "cuisine": "Balinese Grill", "is_veg": False, "price": "$$", "image": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80"},
            {"name": "Alchemy Bali", "cuisine": "Plant-Based & Organic", "is_veg": True, "price": "$$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Uluwatu Temple", "Tegallalang Rice Terrace", "Sacred Monkey Forest", "Mount Batur", "Tanah Lot"]
    },
    {
        "name": "Santorini", "country": "Greece", "state": "Cyclades",
        "latitude": 36.3932, "longitude": 25.4615,
        "budget_category": "Luxury", "climate": "Mediterranean",
        "travel_type": ["Romantic", "Beach", "Luxury", "Cultural"],
        "activities": ["Oia Caldera Sunset Walk", "Caldera Sailing Cruise", "Assyrtiko Wine Tasting", "Akrotiri Archaeological Site"],
        "best_season": "May - October", "avg_cost": 220,
        "image_url": "https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=1000&q=80",
        "description": "Aegean volcanic island celebrated for whitewashed cliffside villages in Oia and Fira overlooking a deep blue caldera.",
        "tags": ["greece", "santorini", "mediterranean", "luxury", "island", "caldera"],
        "hotels": [
            {"name": "Grace Hotel Santorini", "price": 450, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=600&q=80", "facilities": ["Caldera View", "Plunge Pool", "Fine Dining"]},
            {"name": "Oia Cliffside Suites", "price": 195, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=600&q=80", "facilities": ["Terrace", "WiFi", "Breakfast"]}
        ],
        "restaurants": [
            {"name": "Metaxi Mas", "cuisine": "Cycladic & Cretan", "is_veg": True, "price": "$$$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"},
            {"name": "Ammoudi Fish Tavern", "cuisine": "Aegean Seafood", "is_veg": False, "price": "$$$", "image": "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Oia Castle", "Akrotiri Excavations", "Red Beach", "Fira Old Port", "Pyrgos Village"]
    },
    {
        "name": "Kyoto", "country": "Japan", "state": "Kansai",
        "latitude": 35.0116, "longitude": 135.7681,
        "budget_category": "Mid-Range", "climate": "Temperate",
        "travel_type": ["Cultural", "Historical", "Family", "Photography"],
        "activities": ["Fushimi Inari Shrine Trail", "Arashiyama Bamboo Grove", "Kinkaku-ji Pavilion", "Uji Tea Ceremony"],
        "best_season": "March - May & Oct - Nov", "avg_cost": 140,
        "image_url": "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1000&q=80",
        "description": "Japan's historic imperial capital, home to classical Buddhist temples, Shinto shrines, bamboo groves, and preserved wooden machiya districts.",
        "tags": ["japan", "kyoto", "temple", "culture", "historical", "autumn", "sakura"],
        "hotels": [
            {"name": "Hoshinoya Kyoto", "price": 420, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=600&q=80", "facilities": ["Ryokan Suites", "River View", "Tea Lounge"]},
            {"name": "Kyoto Central Inn", "price": 95, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80", "facilities": ["Central Access", "WiFi", "Tea Set"]}
        ],
        "restaurants": [
            {"name": "Gion Karyo", "cuisine": "Japanese Kaiseki", "is_veg": True, "price": "$$$", "image": "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=600&q=80"},
            {"name": "Nishiki Market Stalls", "cuisine": "Kyoto Street Food", "is_veg": False, "price": "$$", "image": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Fushimi Inari Taisha", "Arashiyama Bamboo Forest", "Kinkaku-ji", "Gion Hanamikoji", "Kiyomizu-dera"]
    },
    {
        "name": "Swiss Alps (Zermatt)", "country": "Switzerland", "state": "Valais",
        "latitude": 46.0207, "longitude": 7.7491,
        "budget_category": "Luxury", "climate": "Cold",
        "travel_type": ["Mountain", "Adventure", "Luxury", "Skiing"],
        "activities": ["Gornergrat Cogwheel Railway", "Matterhorn Glacier Paradise", "Five Lakes Alpine Hike", "Winter Skiing"],
        "best_season": "December - April & July - September", "avg_cost": 290,
        "image_url": "https://images.unsplash.com/photo-1530122037265-a5f1f91d3b99?auto=format&fit=crop&w=1000&q=80",
        "description": "Car-free alpine village beneath the Matterhorn peak, offering year-round glacier cableways, winter skiing, and high-altitude trails.",
        "tags": ["switzerland", "zermatt", "alps", "matterhorn", "ski", "mountain", "snow"],
        "hotels": [
            {"name": "The Omnia Zermatt", "price": 520, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&w=600&q=80", "facilities": ["Heated Pool", "Matterhorn View", "Alpine Spa"]},
            {"name": "Chalet Alpine Lodge", "price": 175, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?auto=format&fit=crop&w=600&q=80", "facilities": ["Sauna", "Ski Room", "Breakfast"]}
        ],
        "restaurants": [
            {"name": "Chez Vrony", "cuisine": "Swiss Alpine", "is_veg": True, "price": "$$$$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"},
            {"name": "Whymper-Stube", "cuisine": "Fondue & Raclette", "is_veg": True, "price": "$$$", "image": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Matterhorn Glacier Paradise", "Gornergrat Bahn", "Five Lakes Trail", "Bahnhofstrasse Zermatt", "Sunnegga"]
    },
    {
        "name": "Amalfi Coast", "country": "Italy", "state": "Campania",
        "latitude": 40.634, "longitude": 14.6027,
        "budget_category": "Luxury", "climate": "Mediterranean",
        "travel_type": ["Beach", "Luxury", "Cultural", "Photography"],
        "activities": ["Path of the Gods Hike", "Ravello Villa Gardens", "Positano Coastal Walk", "Amalfi Cathedral Visit"],
        "best_season": "May - September", "avg_cost": 240,
        "image_url": "https://images.unsplash.com/photo-1533105079780-92b9be482077?auto=format&fit=crop&w=1000&q=80",
        "description": "Dramatic Mediterranean coastline along Italy's Sorrento Peninsula linking cliffside Positano, Amalfi, and hilltop Ravello.",
        "tags": ["italy", "amalfi", "positano", "coast", "luxury", "mediterranean"],
        "hotels": [
            {"name": "Le Sirenuse Positano", "price": 620, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80", "facilities": ["Sea Terrace", "Dining", "Pool"]},
            {"name": "Hotel Residence Amalfi", "price": 155, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=600&q=80", "facilities": ["Harbor View", "WiFi", "Breakfast"]}
        ],
        "restaurants": [
            {"name": "La Sponda Positano", "cuisine": "Campanian & Seafood", "is_veg": False, "price": "$$$$", "image": "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=600&q=80"},
            {"name": "Trattoria Da Gemma", "cuisine": "Traditional Italian", "is_veg": True, "price": "$$$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Positano Spiaggia", "Villa Cimbrone Ravello", "Path of the Gods", "Amalfi Cathedral", "Emerald Grotto"]
    },
    {
        "name": "Munnar", "country": "India", "state": "Kerala",
        "latitude": 10.0889, "longitude": 77.0595,
        "budget_category": "Budget", "climate": "Temperate",
        "travel_type": ["Mountain", "Cultural", "Family", "Photography"],
        "activities": ["Eravikulam National Park", "KDHP Tea Museum", "Mattupetty Dam Boating", "Top Station Viewpoint"],
        "best_season": "September - March", "avg_cost": 48,
        "image_url": "https://images.unsplash.com/photo-1580818135730-ebd11086660b?auto=format&fit=crop&w=1000&q=80",
        "description": "Cool Western Ghats hill town in Kerala surrounded by rolling tea plantations, misty valleys, and shola forests.",
        "tags": ["india", "munnar", "kerala", "tea", "hills", "western ghats"],
        "hotels": [
            {"name": "Tea Valley Hillside Retreat", "price": 95, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&w=600&q=80", "facilities": ["Valley View", "Restaurant", "WiFi"]},
            {"name": "Munnar Estate Cottages", "price": 42, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80", "facilities": ["Tea Garden Trail", "Breakfast", "Parking"]}
        ],
        "restaurants": [
            {"name": "Rapsy Restaurant", "cuisine": "Kerala & South Indian", "is_veg": True, "price": "$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"},
            {"name": "Saravana Bhavan Munnar", "cuisine": "South Indian Vegetarian", "is_veg": True, "price": "$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Eravikulam National Park", "Tea Museum", "Mattupetty Dam", "Top Station", "Attukad Waterfalls"]
    },
    {
        "name": "Manali & Solang Valley", "country": "India", "state": "Himachal Pradesh",
        "latitude": 32.2432, "longitude": 77.1892,
        "budget_category": "Budget", "climate": "Cold",
        "travel_type": ["Mountain", "Adventure", "Family", "Solo"],
        "activities": ["Solang Valley Ropeway", "Atal Tunnel & Sissu Excursion", "Old Manali Cafe Walk", "Hadimba Devi Temple"],
        "best_season": "October - June", "avg_cost": 45,
        "image_url": "https://images.unsplash.com/photo-1701517857774-ce9c3c07bd39?auto=format&fit=crop&w=1000&q=80",
        "description": "High-altitude Himalayan valley town in Himachal Pradesh serving as a base for snow sports in Solang Valley and drives through Atal Tunnel.",
        "tags": ["india", "manali", "himachal", "himalayas", "snow", "adventure"],
        "hotels": [
            {"name": "The Himalayan Manali", "price": 115, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&w=600&q=80", "facilities": ["Mountain View", "Fireplace", "Heating", "WiFi"]},
            {"name": "Solang Pine Cottages", "price": 42, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?auto=format&fit=crop&w=600&q=80", "facilities": ["Room Heating", "Mountain Balcony", "Breakfast"]}
        ],
        "restaurants": [
            {"name": "Cafe 1947", "cuisine": "Italian & Riverside Cafe", "is_veg": True, "price": "$$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"},
            {"name": "Johnson's Cafe", "cuisine": "Himachali Trout & North Indian", "is_veg": False, "price": "$$", "image": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Solang Valley", "Atal Tunnel", "Hadimba Devi Temple", "Jogini Waterfalls", "Old Manali"]
    },
    {
        "name": "Kerala Backwaters (Alleppey)", "country": "India", "state": "Kerala",
        "latitude": 9.4981, "longitude": 76.3388,
        "budget_category": "Budget", "climate": "Tropical",
        "travel_type": ["Cultural", "Family", "Nature", "Relaxation"],
        "activities": ["Vembanad Lake Houseboat Cruise", "Kuttanad Village Walk", "Marari Beach Sunset", "Coir Heritage Visit"],
        "best_season": "September - March", "avg_cost": 55,
        "image_url": "https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=1000&q=80",
        "description": "Tranquil network of palm-fringed lagoons, canals, and paddy fields in Alappuzha explored by traditional kettuvallam houseboats.",
        "tags": ["india", "kerala", "alleppey", "backwaters", "houseboat", "tropical"],
        "hotels": [
            {"name": "Punnamada Backwater Resort", "price": 120, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80", "facilities": ["Lakefront", "Ayurveda Spa", "WiFi"]},
            {"name": "Alleppey Heritage Houseboat", "price": 75, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=600&q=80", "facilities": ["Private Deck", "Kerala Meals", "AC"]}
        ],
        "restaurants": [
            {"name": "Thaff Delicacy", "cuisine": "Kerala Coastal", "is_veg": False, "price": "$", "image": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80"},
            {"name": "Halais Restaurant", "cuisine": "South Indian & Vegetarian", "is_veg": True, "price": "$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Vembanad Lake", "Marari Beach", "Alappuzha Lighthouse", "Pathiramanal Island"]
    },
    {
        "name": "Goa", "country": "India", "state": "Goa",
        "latitude": 15.2993, "longitude": 74.124,
        "budget_category": "Budget", "climate": "Tropical",
        "travel_type": ["Beach", "Cultural", "Adventure", "Friends"],
        "activities": ["Palolem & Agonda Beaches", "Old Goa Basilica Heritage Walk", "Fontainhas Latin Quarter", "Dudhsagar Falls Excursion"],
        "best_season": "November - March", "avg_cost": 60,
        "image_url": "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=1000&q=80",
        "description": "Arabian Sea coastal state blending palm-backed coves, Indo-Portuguese quarters in Panaji, and spice plantations.",
        "tags": ["india", "goa", "beach", "coastal", "heritage", "tropical"],
        "hotels": [
            {"name": "Taj Fort Aguada Resort", "price": 210, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=600&q=80", "facilities": ["Ocean View", "Pool", "Spa", "WiFi"]},
            {"name": "Fontainhas Heritage Inn", "price": 58, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=600&q=80", "facilities": ["Courtyard", "Breakfast", "AC"]}
        ],
        "restaurants": [
            {"name": "Gunpowder Assagao", "cuisine": "South Indian & Goan", "is_veg": False, "price": "$$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"},
            {"name": "Bean Me Up Vagator", "cuisine": "Vegan & Coastal", "is_veg": True, "price": "$$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Basilica of Bom Jesus", "Fort Aguada", "Fontainhas", "Palolem Beach", "Chapora Fort"]
    },
    {
        "name": "Jaipur", "country": "India", "state": "Rajasthan",
        "latitude": 26.9124, "longitude": 75.7873,
        "budget_category": "Mid-Range", "climate": "Desert",
        "travel_type": ["Historical", "Cultural", "Photography", "Family"],
        "activities": ["Amber Fort Ascent", "Hawa Mahal Facade Walk", "City Palace Museum", "Jantar Mantar Observatory"],
        "best_season": "October - March", "avg_cost": 75,
        "image_url": "https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=1000&q=80",
        "description": "Rajasthan's Pink City, renowned for sandstone Rajput forts, astronomical monuments, and historic textile bazaars.",
        "tags": ["india", "jaipur", "rajasthan", "forts", "heritage", "palace"],
        "hotels": [
            {"name": "Rambagh Palace Jaipur", "price": 460, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=600&q=80", "facilities": ["Heritage Gardens", "Spa", "Fine Dining"]},
            {"name": "Samode Haveli", "price": 130, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80", "facilities": ["Courtyard Pool", "Breakfast", "WiFi"]}
        ],
        "restaurants": [
            {"name": "Laxmi Misthan Bhandar (LMB)", "cuisine": "Rajasthani Vegetarian", "is_veg": True, "price": "$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"},
            {"name": "1135 AD Amber", "cuisine": "Royal Rajasthani", "is_veg": False, "price": "$$$", "image": "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Amber Fort", "Hawa Mahal", "City Palace", "Jantar Mantar", "Nahargarh Fort"]
    },
    {
        "name": "Udaipur", "country": "India", "state": "Rajasthan",
        "latitude": 24.5854, "longitude": 73.7125,
        "budget_category": "Mid-Range", "climate": "Temperate",
        "travel_type": ["Historical", "Romantic", "Cultural", "Luxury"],
        "activities": ["Lake Pichola Boat Ride", "City Palace Courtyard Tour", "Bagore Ki Haveli Cultural Show", "Monsoon Palace Sunset"],
        "best_season": "October - March", "avg_cost": 85,
        "image_url": "https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=1000&q=80",
        "description": "City of Lakes nestled in the Aravalli Hills, celebrated for marble lakeside palaces and serene evening boat crossings.",
        "tags": ["india", "udaipur", "rajasthan", "lake", "palace", "romantic"],
        "hotels": [
            {"name": "Taj Lake Palace", "price": 540, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80", "facilities": ["Island Palace", "Spa", "Lake View"]},
            {"name": "Jagat Niwas Palace", "price": 95, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80", "facilities": ["Lakefront Terrace", "WiFi", "Breakfast"]}
        ],
        "restaurants": [
            {"name": "Ambrai Ghat Restaurant", "cuisine": "Mewari & North Indian", "is_veg": False, "price": "$$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"},
            {"name": "Millets of Mewar", "cuisine": "Organic Rajasthani", "is_veg": True, "price": "$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Lake Pichola", "City Palace Udaipur", "Jag Mandir", "Sajjangarh Palace", "Saheliyon-ki-Bari"]
    },
    {
        "name": "Leh-Ladakh", "country": "India", "state": "Ladakh",
        "latitude": 34.1526, "longitude": 77.5771,
        "budget_category": "Mid-Range", "climate": "Cold",
        "travel_type": ["Mountain", "Adventure", "Photography", "Solo"],
        "activities": ["Pangong Tso Lake Drive", "Nubra Valley Sand Dunes", "Thiksey Monastery Morning Prayers", "Khardung La Pass"],
        "best_season": "May - September", "avg_cost": 70,
        "image_url": "https://images.unsplash.com/photo-1581793745862-99fde7fa73d2?auto=format&fit=crop&w=1000&q=80",
        "description": "Trans-Himalayan high-altitude desert plateau featuring turquoise glacial lakes, Buddhist monasteries, and dramatic mountain passes.",
        "tags": ["india", "ladakh", "leh", "pangong", "himalayas", "monastery", "adventure"],
        "hotels": [
            {"name": "The Grand Dragon Ladakh", "price": 170, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&w=600&q=80", "facilities": ["Central Heating", "Mountain View", "WiFi"]},
            {"name": "Leh Apricot Eco Stay", "price": 55, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?auto=format&fit=crop&w=600&q=80", "facilities": ["Solar Heating", "Orchard Garden", "Breakfast"]}
        ],
        "restaurants": [
            {"name": "The Tibetan Kitchen", "cuisine": "Tibetan & Ladakhi", "is_veg": True, "price": "$$", "image": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80"},
            {"name": "Bon Appetit Leh", "cuisine": "Himalayan & Continental", "is_veg": True, "price": "$$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Pangong Tso", "Nubra Valley", "Thiksey Monastery", "Shanti Stupa", "Magnetic Hill"]
    },
    {
        "name": "Maui & Honolulu", "country": "USA", "state": "Hawaii",
        "latitude": 20.7984, "longitude": -156.3319,
        "budget_category": "Luxury", "climate": "Tropical",
        "travel_type": ["Beach", "Adventure", "Family", "Luxury"],
        "activities": ["Road to Hana Coastal Drive", "Molokini Crater Snorkeling", "Haleakala Crater Sunrise", "Iao Valley Walk"],
        "best_season": "April - May & September - November", "avg_cost": 265,
        "image_url": "https://images.unsplash.com/photo-1542259009477-d625272157b7?auto=format&fit=crop&w=1000&q=80",
        "description": "Pacific islands uniting volcanic national parks, coastal rainforest waterfalls, and protected coral reefs.",
        "tags": ["usa", "hawaii", "maui", "honolulu", "beach", "volcano", "snorkeling"],
        "hotels": [
            {"name": "Four Seasons Resort Maui", "price": 750, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=600&q=80", "facilities": ["Beachfront", "Pools", "Cabanas"]},
            {"name": "Maui Coastal Lodge", "price": 185, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=600&q=80", "facilities": ["Oceanview", "Pool", "WiFi"]}
        ],
        "restaurants": [
            {"name": "Mama's Fish House", "cuisine": "Hawaiian Seafood", "is_veg": False, "price": "$$$$", "image": "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=600&q=80"},
            {"name": "Monkeypod Kitchen", "cuisine": "Farm-to-Table", "is_veg": True, "price": "$$$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Haleakala National Park", "Road to Hana", "Kaanapali Beach", "Molokini Crater", "Iao Valley"]
    },
    {
        "name": "Cape Town", "country": "South Africa", "state": "Western Cape",
        "latitude": -33.9249, "longitude": 18.4241,
        "budget_category": "Mid-Range", "climate": "Mediterranean",
        "travel_type": ["Adventure", "Beach", "Wildlife", "Cultural"],
        "activities": ["Table Mountain Aerial Cableway", "Boulders Beach Penguin Colony", "Cape Point Scenic Drive", "Kirstenbosch Gardens"],
        "best_season": "November - March", "avg_cost": 115,
        "image_url": "https://images.unsplash.com/photo-1580618672591-eb180b1a973f?auto=format&fit=crop&w=1000&q=80",
        "description": "Coastal South African city framed by Table Mountain, Atlantic beaches, botanical gardens, and the Cape Peninsula.",
        "tags": ["south africa", "cape town", "table mountain", "wildlife", "coastal"],
        "hotels": [
            {"name": "The Silo Hotel", "price": 440, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80", "facilities": ["Rooftop Pool", "Harbor View", "Art Collection"]},
            {"name": "V&A Waterfront Lodge", "price": 105, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80", "facilities": ["Waterfront", "WiFi", "Breakfast"]}
        ],
        "restaurants": [
            {"name": "Kloof Street House", "cuisine": "Contemporary South African", "is_veg": True, "price": "$$$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"},
            {"name": "Codfather Seafood", "cuisine": "Cape Seafood", "is_veg": False, "price": "$$$", "image": "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Table Mountain", "Robben Island", "Boulders Beach", "Kirstenbosch Gardens", "Cape of Good Hope"]
    },
    {
        "name": "Phuket", "country": "Thailand", "state": "Phuket Province",
        "latitude": 7.8804, "longitude": 98.3923,
        "budget_category": "Budget", "climate": "Tropical",
        "travel_type": ["Beach", "Adventure", "Family", "Cultural"],
        "activities": ["Phang Nga Bay Longtail Cruise", "Old Phuket Town Walk", "Kata Noi Swimming", "Big Buddha Overlook"],
        "best_season": "November - April", "avg_cost": 55,
        "image_url": "https://images.unsplash.com/photo-1728042743603-e84b7f033050?auto=format&fit=crop&w=1000&q=80",
        "description": "Andaman Sea island linking limestone karst bays, Sino-Portuguese architecture in Old Phuket Town, and sheltered sandy coves.",
        "tags": ["thailand", "phuket", "andaman", "beach", "island", "tropical"],
        "hotels": [
            {"name": "Trisara Phuket Villas", "price": 410, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=600&q=80", "facilities": ["Private Pool", "Beachfront", "Spa"]},
            {"name": "Old Town Sino Boutique Hotel", "price": 52, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=600&q=80", "facilities": ["Heritage Courtyard", "WiFi", "AC"]}
        ],
        "restaurants": [
            {"name": "Raya Restaurant", "cuisine": "Southern Thai", "is_veg": False, "price": "$$", "image": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80"},
            {"name": "Pure Vegan Heaven Phuket", "cuisine": "Plant-Based Thai", "is_veg": True, "price": "$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Phang Nga Bay", "Old Phuket Town", "Kata Beach", "Promthep Cape"]
    },
    {
        "name": "Paris", "country": "France", "state": "Île-de-France",
        "latitude": 48.8566, "longitude": 2.3522,
        "budget_category": "Luxury", "climate": "Temperate",
        "travel_type": ["Cultural", "Historical", "Luxury", "Romantic"],
        "activities": ["Louvre Museum Galleries", "Seine River Walk", "Le Marais & Montmartre", "Musée d'Orsay"],
        "best_season": "April - June & September - October", "avg_cost": 210,
        "image_url": "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1000&q=80",
        "description": "France's riverside capital of classic Haussmann boulevards, art museums, neighborhood bakeries, and historic Left Bank bookshops.",
        "tags": ["france", "paris", "museum", "architecture", "luxury", "cultural"],
        "hotels": [
            {"name": "Hôtel Plaza Athénée", "price": 680, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=600&q=80", "facilities": ["Courtyard Dining", "Spa", "Concierge"]},
            {"name": "Hôtel Le Saint-Grégoire", "price": 165, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80", "facilities": ["Left Bank", "WiFi", "Breakfast"]}
        ],
        "restaurants": [
            {"name": "Septime Paris", "cuisine": "Modern French", "is_veg": False, "price": "$$$", "image": "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=600&q=80"},
            {"name": "L'Arpège", "cuisine": "Vegetable-Focused French", "is_veg": True, "price": "$$$$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Louvre Museum", "Eiffel Tower", "Musée d'Orsay", "Montmartre", "Sainte-Chapelle"]
    },
    {
        "name": "Dubai", "country": "UAE", "state": "Dubai",
        "latitude": 25.2048, "longitude": 55.2708,
        "budget_category": "Luxury", "climate": "Desert",
        "travel_type": ["Luxury", "Shopping", "Family", "Adventure"],
        "activities": ["Al Fahidi Historic District", "Desert Conservation Reserve", "Burj Khalifa Observation Deck", "Dubai Creek Abra Crossing"],
        "best_season": "November - March", "avg_cost": 225,
        "image_url": "https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=1000&q=80",
        "description": "Arabian Gulf metropolis uniting futuristic architecture, traditional spice souks along Dubai Creek, and desert dunes.",
        "tags": ["uae", "dubai", "desert", "luxury", "architecture", "family"],
        "hotels": [
            {"name": "Al Maha Desert Resort", "price": 590, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80", "facilities": ["Desert Reserve", "Private Pool", "Fine Dining"]},
            {"name": "XVA Art Hotel Al Fahidi", "price": 125, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=600&q=80", "facilities": ["Historic Courtyard", "Art Gallery", "Cafe"]}
        ],
        "restaurants": [
            {"name": "Arabian Tea House", "cuisine": "Emirati", "is_veg": True, "price": "$$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"},
            {"name": "Pierchic Dubai", "cuisine": "Coastal Seafood", "is_veg": False, "price": "$$$$", "image": "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Burj Khalifa", "Al Fahidi Historical Neighbourhood", "Dubai Creek", "Museum of the Future"]
    },
    {
        "name": "Machu Picchu & Cusco", "country": "Peru", "state": "Cusco",
        "latitude": -13.1631, "longitude": -72.545,
        "budget_category": "Mid-Range", "climate": "Temperate",
        "travel_type": ["Adventure", "Historical", "Mountain", "Cultural"],
        "activities": ["Inca Citadel Guided Circuit", "Sacred Valley & Ollantaytambo", "Cusco San Pedro Market", "Sacsayhuamán Stonework"],
        "best_season": "May - October", "avg_cost": 110,
        "image_url": "https://images.unsplash.com/photo-1587595431973-160d0d94add1?auto=format&fit=crop&w=1000&q=80",
        "description": "15th-century Inca citadel perched on an Andean cloud-forest ridge above the Urubamba River and Sacred Valley.",
        "tags": ["peru", "machu picchu", "cusco", "andes", "inca", "historical"],
        "hotels": [
            {"name": "Inkaterra Machu Picchu Pueblo", "price": 320, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&w=600&q=80", "facilities": ["Cloud Forest", "Tea Plantation", "Spa"]},
            {"name": "Cusco Plaza Colonial Inn", "price": 75, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80", "facilities": ["Oxygenated Rooms", "Breakfast", "WiFi"]}
        ],
        "restaurants": [
            {"name": "Cicciolina Cusco", "cuisine": "Andean Mediterranean", "is_veg": False, "price": "$$$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"},
            {"name": "Green Point Cusco", "cuisine": "Peruvian Plant-Based", "is_veg": True, "price": "$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Machu Picchu Citadel", "Huayna Picchu", "Ollantaytambo", "Cusco Plaza de Armas"]
    },
    {
        "name": "Barcelona", "country": "Spain", "state": "Catalonia",
        "latitude": 41.3851, "longitude": 2.1734,
        "budget_category": "Mid-Range", "climate": "Mediterranean",
        "travel_type": ["Cultural", "Beach", "Historical", "Food"],
        "activities": ["Sagrada Família Architecture Tour", "Gothic Quarter Walk", "Park Güell Panorama", "La Boqueria Market"],
        "best_season": "May - June & September - October", "avg_cost": 145,
        "image_url": "https://images.unsplash.com/photo-1583422409516-2895a77efded?auto=format&fit=crop&w=1000&q=80",
        "description": "Catalan coastal capital defined by Antoni Gaudí's modernist landmarks, medieval Gothic alleys, and Mediterranean beaches.",
        "tags": ["spain", "barcelona", "gaudi", "mediterranean", "architecture", "beach"],
        "hotels": [
            {"name": "Hotel Neri Relais & Châteaux", "price": 340, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=600&q=80", "facilities": ["Gothic Quarter", "Rooftop Terrace", "Dining"]},
            {"name": "Praktik Bakery Hotel", "price": 120, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=600&q=80", "facilities": ["Artisan Bakery", "Eixample", "WiFi"]}
        ],
        "restaurants": [
            {"name": "El Xampanyet", "cuisine": "Catalan Tapas", "is_veg": False, "price": "$$", "image": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80"},
            {"name": "Teresa Carles", "cuisine": "Catalan Vegetarian", "is_veg": True, "price": "$$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Basílica de la Sagrada Família", "Park Güell", "Barri Gòtic", "Casa Batlló", "Barceloneta"]
    },
    {
        "name": "Reykjavik", "country": "Iceland", "state": "Capital Region",
        "latitude": 64.1466, "longitude": -21.9426,
        "budget_category": "Luxury", "climate": "Cold",
        "travel_type": ["Adventure", "Mountain", "Photography", "Nature"],
        "activities": ["Golden Circle Geothermal Route", "Thingvellir Rift Valley", "Hallgrímskirkja Harbour Walk", "Geothermal Lagoon Soak"],
        "best_season": "June - August & September - March", "avg_cost": 240,
        "image_url": "https://images.unsplash.com/photo-1504893524553-b855bce32c67?auto=format&fit=crop&w=1000&q=80",
        "description": "Northernmost world capital offering gateway access to volcanic craters, geysers, glaciers, and winter aurora skies.",
        "tags": ["iceland", "reykjavik", "nordic", "glacier", "geothermal", "cold"],
        "hotels": [
            {"name": "The Reykjavik Edition", "price": 390, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&w=600&q=80", "facilities": ["Harbor View", "Spa", "Nordic Dining"]},
            {"name": "Kvosin Downtown Hotel", "price": 175, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?auto=format&fit=crop&w=600&q=80", "facilities": ["City Center", "Kitchenette", "WiFi"]}
        ],
        "restaurants": [
            {"name": "Matur og Drykkur", "cuisine": "Modern Icelandic", "is_veg": False, "price": "$$$", "image": "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=600&q=80"},
            {"name": "Gló Reykjavik", "cuisine": "Nordic Vegetarian", "is_veg": True, "price": "$$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Hallgrímskirkja", "Harpa Concert Hall", "Thingvellir National Park", "Geysir", "Gullfoss"]
    },
    {
        "name": "Queenstown", "country": "New Zealand", "state": "Otago",
        "latitude": -45.0312, "longitude": 168.6626,
        "budget_category": "Mid-Range", "climate": "Temperate",
        "travel_type": ["Adventure", "Mountain", "Photography", "Nature"],
        "activities": ["Skyline Gondola & Ben Lomond", "Lake Wakatipu Cruise", "Arrowtown Historic Walk", "Milford Sound Day Trip"],
        "best_season": "December - March & June - August", "avg_cost": 165,
        "image_url": "https://images.unsplash.com/photo-1507699622108-4be3abd695ad?auto=format&fit=crop&w=1000&q=80",
        "description": "South Island alpine town set on glacial Lake Wakatipu beneath the Remarkables mountain range.",
        "tags": ["new zealand", "queenstown", "otago", "lake", "alpine", "adventure"],
        "hotels": [
            {"name": "Eichardt's Private Hotel", "price": 480, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&w=600&q=80", "facilities": ["Lakefront", "Fireplace", "Concierge"]},
            {"name": "Sherwood Queenstown", "price": 135, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?auto=format&fit=crop&w=600&q=80", "facilities": ["Kitchen Garden", "Yoga Studio", "Lake View"]}
        ],
        "restaurants": [
            {"name": "Botswana Butchery", "cuisine": "Otago Grill", "is_veg": False, "price": "$$$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"},
            {"name": "Sherwood Kitchen", "cuisine": "Seasonal Farm-to-Table", "is_veg": True, "price": "$$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Lake Wakatipu", "The Remarkables", "Skyline Queenstown", "Arrowtown", "Glenorchy"]
    },
    {
        "name": "Vancouver", "country": "Canada", "state": "British Columbia",
        "latitude": 49.2827, "longitude": -123.1207,
        "budget_category": "Mid-Range", "climate": "Temperate",
        "travel_type": ["Nature", "Mountain", "Family", "Cultural"],
        "activities": ["Stanley Park Seawall", "Granville Island Public Market", "Capilano Suspension Bridge", "Grouse Mountain Gondola"],
        "best_season": "June - September", "avg_cost": 155,
        "image_url": "https://images.unsplash.com/photo-1559511260-66a654ae982a?auto=format&fit=crop&w=1000&q=80",
        "description": "Pacific Northwest seaport ringed by coastal temperate rainforests, seawall cycling paths, and snow-dusted Coast Mountains.",
        "tags": ["canada", "vancouver", "pacific", "stanley park", "mountains", "family"],
        "hotels": [
            {"name": "Fairmont Pacific Rim", "price": 340, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80", "facilities": ["Harbor View", "Spa", "Pool"]},
            {"name": "Sylvia Hotel English Bay", "price": 135, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80", "facilities": ["Beachfront", "Historic Building", "WiFi"]}
        ],
        "restaurants": [
            {"name": "The Acorn Vancouver", "cuisine": "Pacific Vegetarian", "is_veg": True, "price": "$$$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"},
            {"name": "Blue Water Cafe", "cuisine": "Pacific Seafood", "is_veg": False, "price": "$$$$", "image": "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Stanley Park", "Granville Island", "Gastown", "Capilano Bridge", "Grouse Mountain"]
    },
    {
        "name": "Rome", "country": "Italy", "state": "Lazio",
        "latitude": 41.9028, "longitude": 12.4964,
        "budget_category": "Mid-Range", "climate": "Mediterranean",
        "travel_type": ["Historical", "Cultural", "Food", "Family"],
        "activities": ["Colosseum & Roman Forum", "Pantheon & Piazza Navona", "Vatican Museums", "Trastevere Evening Stroll"],
        "best_season": "April - June & September - October", "avg_cost": 160,
        "image_url": "https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=1000&q=80",
        "description": "Italy's Eternal City layering classical Roman ruins, Renaissance piazzas, Baroque fountains, and trattoria neighborhoods.",
        "tags": ["italy", "rome", "colosseum", "historical", "food", "mediterranean"],
        "hotels": [
            {"name": "Hotel Hassler Roma", "price": 580, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=600&q=80", "facilities": ["Spanish Steps View", "Terrace", "Spa"]},
            {"name": "Chapter Roma", "price": 150, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=600&q=80", "facilities": ["Central", "WiFi", "Breakfast"]}
        ],
        "restaurants": [
            {"name": "Roscioli Salumeria", "cuisine": "Roman Pasta & Deli", "is_veg": False, "price": "$$$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"},
            {"name": "Il Margutta", "cuisine": "Roman Vegetarian", "is_veg": True, "price": "$$$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Colosseum", "Roman Forum", "Pantheon", "Trevi Fountain", "Trastevere"]
    },
    {
        "name": "Tokyo", "country": "Japan", "state": "Kanto",
        "latitude": 35.6762, "longitude": 139.6503,
        "budget_category": "Mid-Range", "climate": "Temperate",
        "travel_type": ["Cultural", "Food", "Shopping", "Family"],
        "activities": ["Senso-ji Temple Asakusa", "Meiji Jingu Forest Walk", "Tsukiji Outer Market", "Shibuya & Yanaka Districts"],
        "best_season": "March - May & October - November", "avg_cost": 165,
        "image_url": "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=1000&q=80",
        "description": "Japan's vast metropolis where quiet cedar-shaded shrines sit minutes away from contemporary design districts and culinary alleys.",
        "tags": ["japan", "tokyo", "food", "culture", "urban", "shrines"],
        "hotels": [
            {"name": "Aman Tokyo", "price": 720, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=600&q=80", "facilities": ["Skyline View", "Onsen", "Spa"]},
            {"name": "Hotel Niwa Tokyo", "price": 140, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80", "facilities": ["Courtyard Garden", "WiFi", "Central"]}
        ],
        "restaurants": [
            {"name": "Tsukiji Sushi Dai", "cuisine": "Edomae Sushi", "is_veg": False, "price": "$$$", "image": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80"},
            {"name": "T's Tantan Tokyo", "cuisine": "Plant-Based Ramen", "is_veg": True, "price": "$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Senso-ji Temple", "Meiji Jingu", "Tsukiji Outer Market", "Ueno Park", "Shinjuku Gyoen"]
    },
    {
        "name": "Singapore", "country": "Singapore", "state": "Central Region",
        "latitude": 1.3521, "longitude": 103.8198,
        "budget_category": "Mid-Range", "climate": "Tropical",
        "travel_type": ["Family", "Food", "Cultural", "Luxury"],
        "activities": ["Gardens by the Bay Conservatories", "Kampong Glam & Chinatown", "Singapore Botanic Gardens", "Hawker Centre Tasting"],
        "best_season": "February - April & July - September", "avg_cost": 175,
        "image_url": "https://images.unsplash.com/photo-1525625293386-3f8f99389edd?auto=format&fit=crop&w=1000&q=80",
        "description": "Equatorial garden city-state combining tropical conservatories, UNESCO botanic grounds, and heritage Peranakan shophouses.",
        "tags": ["singapore", "tropical", "gardens", "food", "family", "asia"],
        "hotels": [
            {"name": "Raffles Singapore", "price": 650, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80", "facilities": ["Heritage Suites", "Pool", "Spa"]},
            {"name": "The Vagabond Club", "price": 165, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=600&q=80", "facilities": ["Little India", "WiFi", "Breakfast"]}
        ],
        "restaurants": [
            {"name": "Maxwell Food Centre", "cuisine": "Singaporean Hawker", "is_veg": False, "price": "$", "image": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80"},
            {"name": "Whole Earth Singapore", "cuisine": "Peranakan Vegetarian", "is_veg": True, "price": "$$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Gardens by the Bay", "Singapore Botanic Gardens", "Chinatown", "Kampong Glam"]
    },
    {
        "name": "London", "country": "United Kingdom", "state": "England",
        "latitude": 51.5072, "longitude": -0.1276,
        "budget_category": "Luxury", "climate": "Temperate",
        "travel_type": ["Cultural", "Historical", "Family", "Shopping"],
        "activities": ["British Museum Galleries", "Thames South Bank Walk", "Borough Market", "Hyde Park & Kensington"],
        "best_season": "May - September", "avg_cost": 215,
        "image_url": "https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?auto=format&fit=crop&w=1000&q=80",
        "description": "Historic Thames metropolis uniting world-class public museums, royal parks, West End theatre, and diverse neighborhood markets.",
        "tags": ["uk", "london", "museum", "historical", "thames", "cultural"],
        "hotels": [
            {"name": "Claridge's Mayfair", "price": 620, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=600&q=80", "facilities": ["Mayfair", "Afternoon Tea", "Spa"]},
            {"name": "The Hoxton Holborn", "price": 180, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80", "facilities": ["Central", "WiFi", "Cafe"]}
        ],
        "restaurants": [
            {"name": "Dishoom Covent Garden", "cuisine": "Bombay Cafe", "is_veg": True, "price": "$$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"},
            {"name": "Borough Market Traders", "cuisine": "Artisan British & Global", "is_veg": False, "price": "$$", "image": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["British Museum", "Tower of London", "Borough Market", "Westminster Abbey", "Hyde Park"]
    },
    {
        "name": "New York City", "country": "USA", "state": "New York",
        "latitude": 40.7128, "longitude": -74.006,
        "budget_category": "Luxury", "climate": "Temperate",
        "travel_type": ["Cultural", "Food", "Shopping", "Photography"],
        "activities": ["Central Park Loop", "Metropolitan Museum of Art", "The High Line & Chelsea", "Brooklyn Bridge Crossing"],
        "best_season": "April - June & September - November", "avg_cost": 250,
        "image_url": "https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?auto=format&fit=crop&w=1000&q=80",
        "description": "Global cultural capital spanning Manhattan's historic avenues, major art institutions, Central Park, and Brooklyn's waterfront.",
        "tags": ["usa", "new york", "manhattan", "museums", "food", "urban"],
        "hotels": [
            {"name": "The Carlyle Rosewood", "price": 640, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=600&q=80", "facilities": ["Upper East Side", "Jazz Lounge", "Spa"]},
            {"name": "Arlo SoHo", "price": 195, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=600&q=80", "facilities": ["Courtyard", "Rooftop", "WiFi"]}
        ],
        "restaurants": [
            {"name": "Gramercy Tavern", "cuisine": "Seasonal American", "is_veg": False, "price": "$$$$", "image": "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=600&q=80"},
            {"name": "Dirt Candy", "cuisine": "Vegetable-Forward Dining", "is_veg": True, "price": "$$$", "image": "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Central Park", "The Met", "The High Line", "Brooklyn Bridge", "Grand Central Terminal"]
    },
    {
        "name": "Istanbul", "country": "Türkiye", "state": "Marmara",
        "latitude": 41.0082, "longitude": 28.9784,
        "budget_category": "Mid-Range", "climate": "Mediterranean",
        "travel_type": ["Historical", "Cultural", "Food", "Photography"],
        "activities": ["Hagia Sophia & Sultanahmet", "Bosphorus Strait Ferry", "Grand Bazaar & Spice Market", "Karaköy & Galata Walk"],
        "best_season": "April - May & September - October", "avg_cost": 105,
        "image_url": "https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?auto=format&fit=crop&w=1000&q=80",
        "description": "Transcontinental city straddling the Bosphorus Strait, uniting Byzantine monuments, Ottoman palaces, and lively ferry piers.",
        "tags": ["turkey", "istanbul", "bosphorus", "historical", "bazaar", "cultural"],
        "hotels": [
            {"name": "Four Seasons Bosphorus", "price": 460, "currency": "USD", "luxury": True, "image": "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80", "facilities": ["Bosphorus Waterfront", "Hammam", "Pool"]},
            {"name": "Vault Karaköy House Hotel", "price": 115, "currency": "USD", "luxury": False, "image": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80", "facilities": ["Galata District", "Breakfast", "WiFi"]}
        ],
        "restaurants": [
            {"name": "Çiya Sofrası", "cuisine": "Anatolian Regional", "is_veg": True, "price": "$$", "image": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"},
            {"name": "Karaköy Lokantası", "cuisine": "Meze & Bosphorus Seafood", "is_veg": False, "price": "$$$", "image": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80"}
        ],
        "attractions": ["Hagia Sophia", "Topkapi Palace", "Grand Bazaar", "Galata Tower", "Bosphorus Ferry"]
    }
]


def _ensure_user_columns():
    """Idempotently add production auth columns to existing users table across SQLite and PostgreSQL."""
    try:
        inspector = inspect(db.engine)
        if 'users' not in inspector.get_table_names():
            return
        cols = {col['name'] for col in inspector.get_columns('users')}
        is_pg = db.engine.dialect.name == 'postgresql'
        migrations = [
            ('full_name', 'ALTER TABLE users ADD COLUMN full_name VARCHAR(120)'),
            (
                'email_verified',
                'ALTER TABLE users ADD COLUMN email_verified BOOLEAN DEFAULT FALSE'
                if is_pg
                else 'ALTER TABLE users ADD COLUMN email_verified BOOLEAN DEFAULT 0',
            ),
            ('firebase_uid', 'ALTER TABLE users ADD COLUMN firebase_uid VARCHAR(128)'),
            ('auth_provider', "ALTER TABLE users ADD COLUMN auth_provider VARCHAR(32) DEFAULT 'password'"),
            ('terms_accepted_at', 'ALTER TABLE users ADD COLUMN terms_accepted_at TIMESTAMP'),
            ('privacy_accepted_at', 'ALTER TABLE users ADD COLUMN privacy_accepted_at TIMESTAMP'),
            ('last_login_at', 'ALTER TABLE users ADD COLUMN last_login_at TIMESTAMP'),
            ('token_version', 'ALTER TABLE users ADD COLUMN token_version INTEGER DEFAULT 1'),
        ]
        newly_added = set()
        for col_name, ddl in migrations:
            if col_name not in cols:
                db.session.execute(text(ddl))
                newly_added.add(col_name)
        db.session.execute(text('CREATE UNIQUE INDEX IF NOT EXISTS ix_users_firebase_uid ON users(firebase_uid)'))
        if 'email_verified' in newly_added:
            # Preserve seamless access for existing pre-migration user accounts
            db.session.execute(text("UPDATE users SET email_verified = TRUE WHERE email_verified IS NULL OR email_verified = FALSE"))
        if 'token_version' in newly_added:
            db.session.execute(text("UPDATE users SET token_version = 1 WHERE token_version IS NULL"))
        if 'auth_provider' in newly_added:
            db.session.execute(text("UPDATE users SET auth_provider = 'password' WHERE auth_provider IS NULL"))
        db.session.commit()
    except Exception:
        db.session.rollback()


def _ensure_destination_columns():
    """Idempotently add new Destination metadata columns across SQLite and PostgreSQL."""
    try:
        inspector = inspect(db.engine)
        cols = {col['name'] for col in inspector.get_columns('destinations')}
        migrations = [
            ('district', 'ALTER TABLE destinations ADD COLUMN district VARCHAR(120)'),
            ('category', 'ALTER TABLE destinations ADD COLUMN category VARCHAR(100)'),
            ('nearest_airport', 'ALTER TABLE destinations ADD COLUMN nearest_airport VARCHAR(200)'),
            ('nearby_railway_stations', 'ALTER TABLE destinations ADD COLUMN nearby_railway_stations TEXT'),
            ('source_reference', 'ALTER TABLE destinations ADD COLUMN source_reference VARCHAR(255)'),
        ]
        for col_name, ddl in migrations:
            if col_name not in cols:
                db.session.execute(text(ddl))
        db.session.commit()
    except Exception:
        db.session.rollback()


def _merged_catalog():
    """Combine international curated catalog with 528+ verified Indian destinations."""
    india_by_name = {d['name'].casefold(): d for d in ALL_INDIA_DESTINATIONS}
    combined = list(ALL_INDIA_DESTINATIONS)
    for entry in VERIFIED_DESTINATIONS:
        key = entry['name'].casefold()
        if key in india_by_name:
            # Preserve hand-picked Unsplash URL & hotels/restaurants from VERIFIED_DESTINATIONS
            india_by_name[key]['image_url'] = entry.get('image_url') or india_by_name[key]['image_url']
            if entry.get('hotels'):
                india_by_name[key]['hotels'] = entry['hotels']
            if entry.get('restaurants'):
                india_by_name[key]['restaurants'] = entry['restaurants']
        else:
            combined.append({
                **entry,
                'district': entry.get('district') or entry.get('state'),
                'category': entry.get('category') or (entry.get('travel_type') or ['Destination'])[0],
                'nearest_airport': entry.get('nearest_airport'),
                'nearby_railway_stations': entry.get('nearby_railway_stations') or [],
                'source_reference': entry.get('source_reference') or 'TripDNA Curated Global Registry',
            })
    return combined


def seed_database():
    db.create_all()
    _ensure_user_columns()
    _ensure_destination_columns()

    # 1. Create Default Users if not exists
    if os.getenv('TRIPDNA_DEMO_ACCOUNTS') == '1' and not User.query.filter_by(username='demo_user').first():
        user = User(
            username='demo_user',
            email='user@tripdna.com',
            password_hash=generate_password_hash('password123'),
            role='user',
            age=28,
            gender='Female',
            country='India',
            budget_pref='Moderate',
            travel_style='Couple',
            climate_pref='Tropical',
            profile_pic='https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=400&q=80'
        )
        db.session.add(user)

    if os.getenv('ADMIN_EMAIL') and len(os.getenv('ADMIN_PASSWORD','')) >= 12 and not User.query.filter_by(username='admin').first():
        admin = User(
            username='admin',
            email=os.environ['ADMIN_EMAIL'],
            password_hash=generate_password_hash(os.environ['ADMIN_PASSWORD']),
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

    # 2. Synchronize verified real-world catalog (528+ Indian + international)
    catalog = _merged_catalog()
    existing_by_name = {d.name: d for d in Destination.query.all()}
    review_rows = (
        db.session.query(Review.destination_id, func.count(Review.id), func.avg(Review.rating))
        .group_by(Review.destination_id)
        .all()
    )
    review_avg_by_id = {dest_id: round(avg_val, 1) for dest_id, cnt, avg_val in review_rows if cnt > 0}

    # Fast path when database is already synchronized with full India catalog & updated media URLs
    catalog_by_name = {entry['name']: entry for entry in catalog}
    media_in_sync = all(
        existing_by_name.get(nm) and existing_by_name[nm].image_url == catalog_by_name[nm]['image_url']
        for nm in ('Munnar', 'Manali', 'Shimla', 'Kavaratti Island')
        if nm in catalog_by_name
    )
    if media_in_sync and len(existing_by_name) >= len(catalog) and all(
        existing_by_name.get(entry['name']) and existing_by_name[entry['name']].source_reference
        for entry in catalog[:5]
    ) and existing_by_name.get(catalog[-1]['name']):
        return

    for entry in catalog:
        existing = existing_by_name.get(entry['name'])
        real_avg = review_avg_by_id.get(existing.id) if existing else None

        fields = dict(
            name=entry['name'],
            country=entry['country'],
            state=entry['state'],
            district=entry.get('district'),
            category=entry.get('category'),
            latitude=entry['latitude'],
            longitude=entry['longitude'],
            budget_category=entry['budget_category'],
            climate=entry['climate'],
            travel_type=', '.join(entry['travel_type']),
            activities=json.dumps(entry['activities']),
            hotels_data=json.dumps(entry['hotels']),
            restaurants_data=json.dumps(entry['restaurants']),
            nearby_attractions=json.dumps(entry['attractions']),
            nearest_airport=entry.get('nearest_airport'),
            nearby_railway_stations=json.dumps(entry.get('nearby_railway_stations') or []),
            best_season=entry['best_season'],
            avg_rating=real_avg,
            avg_cost=entry['avg_cost'],
            image_url=entry['image_url'],
            description=entry['description'],
            tags=','.join(entry['tags']),
            source_reference=entry.get('source_reference'),
        )

        if existing:
            for k, v in fields.items():
                setattr(existing, k, v)
        else:
            db.session.add(Destination(**fields))

    db.session.commit()
    print(f"Verified catalog ready: {Destination.query.count()} real-world destinations.")
