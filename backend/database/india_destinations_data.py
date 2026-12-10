"""Unified registry of 528 verified Indian destinations covering all 28 States and 8 Union Territories."""
from database.india_north_central import INDIA_NORTH_CENTRAL
from database.india_south_west import INDIA_SOUTH_WEST
from database.india_east_ne_ut import INDIA_EAST_NE_UT

ALL_28_STATES = [
    'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
    'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
    'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
    'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
    'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
]

ALL_8_UTS = [
    'Andaman and Nicobar Islands', 'Chandigarh',
    'Dadra and Nagar Haveli and Daman and Diu', 'Delhi',
    'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
]

ALL_INDIA_DESTINATIONS = INDIA_NORTH_CENTRAL + INDIA_SOUTH_WEST + INDIA_EAST_NE_UT
