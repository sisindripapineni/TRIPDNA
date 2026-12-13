"""Verified Indian Railways station directory & modular authorized railway API adapter."""
from collections import OrderedDict
from datetime import date, datetime, timezone
import json
import math
import os
import re
from threading import Lock
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from services.search_utils import expand_query_terms, fuzzy_token_score

OFFICIAL_RAIL_LINKS = {
    'irctc_booking': 'https://www.irctc.co.in/nget/train-search',
    'ntes_live': 'https://enquiry.indianrail.gov.in/mntes/',
    'indian_rail_enquiry': 'https://www.indianrail.gov.in/enquiry/StaticPages/StaticEnquiry.jsp?StaticPage=index.html',
}

RAIL_STATIONS = [
    # Delhi NCR Multi-Station Cluster
    {'code': 'NDLS', 'name': 'New Delhi Railway Station', 'city': 'New Delhi', 'state': 'Delhi', 'zone': 'NR', 'lat': 28.6429, 'lon': 77.2195, 'metro': True},
    {'code': 'NZM', 'name': 'Hazrat Nizamuddin Railway Station', 'city': 'New Delhi', 'state': 'Delhi', 'zone': 'NR', 'lat': 28.5887, 'lon': 77.2535, 'metro': True},
    {'code': 'DLI', 'name': 'Old Delhi Junction', 'city': 'New Delhi', 'state': 'Delhi', 'zone': 'NR', 'lat': 28.6619, 'lon': 77.2280, 'metro': True},
    {'code': 'ANVT', 'name': 'Anand Vihar Terminal', 'city': 'New Delhi', 'state': 'Delhi', 'zone': 'NR', 'lat': 28.6469, 'lon': 77.3160, 'metro': True},
    {'code': 'DEE', 'name': 'Delhi Sarai Rohilla', 'city': 'New Delhi', 'state': 'Delhi', 'zone': 'NR', 'lat': 28.6615, 'lon': 77.1852, 'metro': True},
    {'code': 'DEC', 'name': 'Delhi Cantt', 'city': 'New Delhi', 'state': 'Delhi', 'zone': 'NR', 'lat': 28.6094, 'lon': 77.1292, 'metro': True},
    # Mumbai Multi-Station Cluster
    {'code': 'CSMT', 'name': 'Chhatrapati Shivaji Maharaj Terminus', 'city': 'Mumbai', 'state': 'Maharashtra', 'zone': 'CR', 'lat': 18.9398, 'lon': 72.8355, 'metro': True},
    {'code': 'MMCT', 'name': 'Mumbai Central', 'city': 'Mumbai', 'state': 'Maharashtra', 'zone': 'WR', 'lat': 18.9690, 'lon': 72.8193, 'metro': True},
    {'code': 'LTT', 'name': 'Lokmanya Tilak Terminus', 'city': 'Mumbai', 'state': 'Maharashtra', 'zone': 'CR', 'lat': 19.0699, 'lon': 72.8919, 'metro': True},
    {'code': 'BDTS', 'name': 'Bandra Terminus', 'city': 'Mumbai', 'state': 'Maharashtra', 'zone': 'WR', 'lat': 19.0620, 'lon': 72.8406, 'metro': True},
    {'code': 'DR', 'name': 'Dadar Central / Western', 'city': 'Mumbai', 'state': 'Maharashtra', 'zone': 'CR', 'lat': 19.0178, 'lon': 72.8432, 'metro': True},
    {'code': 'TNA', 'name': 'Thane Junction', 'city': 'Mumbai / Thane', 'state': 'Maharashtra', 'zone': 'CR', 'lat': 19.1860, 'lon': 72.9759, 'metro': True},
    {'code': 'KYN', 'name': 'Kalyan Junction', 'city': 'Mumbai / Kalyan', 'state': 'Maharashtra', 'zone': 'CR', 'lat': 19.2352, 'lon': 73.1305, 'metro': True},
    # Kolkata Multi-Station Cluster
    {'code': 'HWH', 'name': 'Howrah Junction', 'city': 'Kolkata', 'state': 'West Bengal', 'zone': 'ER', 'lat': 22.5839, 'lon': 88.3426, 'metro': True},
    {'code': 'SDAH', 'name': 'Sealdah Railway Station', 'city': 'Kolkata', 'state': 'West Bengal', 'zone': 'ER', 'lat': 22.5675, 'lon': 88.3705, 'metro': True},
    {'code': 'KOAA', 'name': 'Kolkata Terminal (Chitpur)', 'city': 'Kolkata', 'state': 'West Bengal', 'zone': 'ER', 'lat': 22.6014, 'lon': 88.3847, 'metro': True},
    {'code': 'SHM', 'name': 'Shalimar Station', 'city': 'Kolkata', 'state': 'West Bengal', 'zone': 'SER', 'lat': 22.5539, 'lon': 88.3204, 'metro': True},
    # Chennai Multi-Station Cluster
    {'code': 'MAS', 'name': 'Puratchi Thalaivar Dr. MGR Chennai Central', 'city': 'Chennai', 'state': 'Tamil Nadu', 'zone': 'SR', 'lat': 13.0827, 'lon': 80.2750, 'metro': True},
    {'code': 'MS', 'name': 'Chennai Egmore', 'city': 'Chennai', 'state': 'Tamil Nadu', 'zone': 'SR', 'lat': 13.0732, 'lon': 80.2610, 'metro': True},
    {'code': 'TBM', 'name': 'Tambaram Station', 'city': 'Chennai', 'state': 'Tamil Nadu', 'zone': 'SR', 'lat': 12.9249, 'lon': 80.1180, 'metro': True},
    {'code': 'PER', 'name': 'Perambur Station', 'city': 'Chennai', 'state': 'Tamil Nadu', 'zone': 'SR', 'lat': 13.1076, 'lon': 80.2442, 'metro': True},
    # Bengaluru Multi-Station Cluster
    {'code': 'SBC', 'name': 'KSR Bengaluru City Junction', 'city': 'Bengaluru', 'state': 'Karnataka', 'zone': 'SWR', 'lat': 12.9781, 'lon': 77.5697, 'metro': True},
    {'code': 'YPR', 'name': 'Yesvantpur Junction', 'city': 'Bengaluru', 'state': 'Karnataka', 'zone': 'SWR', 'lat': 13.0238, 'lon': 77.5504, 'metro': True},
    {'code': 'SMVB', 'name': 'Sir M. Visvesvaraya Terminal', 'city': 'Bengaluru', 'state': 'Karnataka', 'zone': 'SWR', 'lat': 12.9968, 'lon': 77.6486, 'metro': True},
    {'code': 'KJM', 'name': 'Krishnarajapuram', 'city': 'Bengaluru', 'state': 'Karnataka', 'zone': 'SWR', 'lat': 13.0007, 'lon': 77.6744, 'metro': True},
    {'code': 'BNC', 'name': 'Bengaluru Cantonment', 'city': 'Bengaluru', 'state': 'Karnataka', 'zone': 'SWR', 'lat': 12.9936, 'lon': 77.5980, 'metro': True},
    # Hyderabad Multi-Station Cluster
    {'code': 'SC', 'name': 'Secunderabad Junction', 'city': 'Hyderabad', 'state': 'Telangana', 'zone': 'SCR', 'lat': 17.4337, 'lon': 78.5016, 'metro': True},
    {'code': 'HYB', 'name': 'Hyderabad Deccan (Nampally)', 'city': 'Hyderabad', 'state': 'Telangana', 'zone': 'SCR', 'lat': 17.3924, 'lon': 78.4677, 'metro': True},
    {'code': 'KCG', 'name': 'Kacheguda Station', 'city': 'Hyderabad', 'state': 'Telangana', 'zone': 'SCR', 'lat': 17.3887, 'lon': 78.4979, 'metro': True},
    {'code': 'LPI', 'name': 'Lingampalli', 'city': 'Hyderabad', 'state': 'Telangana', 'zone': 'SCR', 'lat': 17.4836, 'lon': 78.3168, 'metro': True},
    # Major Indian Junctions & Tourist Railheads
    {'code': 'PUNE', 'name': 'Pune Junction', 'city': 'Pune', 'state': 'Maharashtra', 'zone': 'CR', 'lat': 18.5289, 'lon': 73.8744, 'metro': False},
    {'code': 'LNL', 'name': 'Lonavala Station', 'city': 'Lonavala', 'state': 'Maharashtra', 'zone': 'CR', 'lat': 18.7481, 'lon': 73.4072, 'metro': False},
    {'code': 'AWB', 'name': 'Aurangabad Station', 'city': 'Chhatrapati Sambhajinagar', 'state': 'Maharashtra', 'zone': 'SCR', 'lat': 19.8606, 'lon': 75.3114, 'metro': False},
    {'code': 'NK', 'name': 'Nashik Road', 'city': 'Nashik', 'state': 'Maharashtra', 'zone': 'CR', 'lat': 19.9517, 'lon': 73.8404, 'metro': False},
    {'code': 'SNSI', 'name': 'Sainagar Shirdi', 'city': 'Shirdi', 'state': 'Maharashtra', 'zone': 'CR', 'lat': 19.7764, 'lon': 74.4775, 'metro': False},
    {'code': 'NGP', 'name': 'Nagpur Junction', 'city': 'Nagpur', 'state': 'Maharashtra', 'zone': 'CR', 'lat': 21.1524, 'lon': 79.0889, 'metro': False},
    {'code': 'KOP', 'name': 'CSMT Kolhapur', 'city': 'Kolhapur', 'state': 'Maharashtra', 'zone': 'CR', 'lat': 16.7029, 'lon': 74.2377, 'metro': False},
    {'code': 'RN', 'name': 'Ratnagiri Station', 'city': 'Ratnagiri', 'state': 'Maharashtra', 'zone': 'KR', 'lat': 16.9936, 'lon': 73.3446, 'metro': False},
    {'code': 'MAO', 'name': 'Madgaon Junction', 'city': 'Margao (South Goa)', 'state': 'Goa', 'zone': 'KR', 'lat': 15.2683, 'lon': 73.9687, 'metro': False},
    {'code': 'KRMI', 'name': 'Karmali Station', 'city': 'Panaji / Old Goa', 'state': 'Goa', 'zone': 'KR', 'lat': 15.4900, 'lon': 73.9300, 'metro': False},
    {'code': 'THVM', 'name': 'Thivim Station', 'city': 'North Goa (Mapusa)', 'state': 'Goa', 'zone': 'KR', 'lat': 15.6194, 'lon': 73.8358, 'metro': False},
    {'code': 'ADI', 'name': 'Ahmedabad Junction (Kalupur)', 'city': 'Ahmedabad', 'state': 'Gujarat', 'zone': 'WR', 'lat': 23.0267, 'lon': 72.6011, 'metro': False},
    {'code': 'BRC', 'name': 'Vadodara Junction', 'city': 'Vadodara', 'state': 'Gujarat', 'zone': 'WR', 'lat': 22.3106, 'lon': 73.1810, 'metro': False},
    {'code': 'ST', 'name': 'Surat Station', 'city': 'Surat', 'state': 'Gujarat', 'zone': 'WR', 'lat': 21.2054, 'lon': 72.8407, 'metro': False},
    {'code': 'BHUJ', 'name': 'Bhuj Station', 'city': 'Bhuj (Rann of Kutch)', 'state': 'Gujarat', 'zone': 'WR', 'lat': 23.2571, 'lon': 69.6854, 'metro': False},
    {'code': 'DWK', 'name': 'Dwarka Station', 'city': 'Dwarka', 'state': 'Gujarat', 'zone': 'WR', 'lat': 22.2442, 'lon': 68.9792, 'metro': False},
    {'code': 'VRL', 'name': 'Veraval Junction', 'city': 'Veraval / Somnath / Gir', 'state': 'Gujarat', 'zone': 'WR', 'lat': 20.9163, 'lon': 70.3694, 'metro': False},
    {'code': 'EKNR', 'name': 'Ekta Nagar (Kevadia)', 'city': 'Statue of Unity', 'state': 'Gujarat', 'zone': 'WR', 'lat': 21.8555, 'lon': 73.7024, 'metro': False},
    {'code': 'JP', 'name': 'Jaipur Junction', 'city': 'Jaipur', 'state': 'Rajasthan', 'zone': 'NWR', 'lat': 26.9196, 'lon': 75.7880, 'metro': False},
    {'code': 'UDZ', 'name': 'Udaipur City', 'city': 'Udaipur', 'state': 'Rajasthan', 'zone': 'NWR', 'lat': 24.5687, 'lon': 73.7009, 'metro': False},
    {'code': 'JU', 'name': 'Jodhpur Junction', 'city': 'Jodhpur', 'state': 'Rajasthan', 'zone': 'NWR', 'lat': 26.2839, 'lon': 73.0229, 'metro': False},
    {'code': 'JSM', 'name': 'Jaisalmer Station', 'city': 'Jaisalmer', 'state': 'Rajasthan', 'zone': 'NWR', 'lat': 26.9102, 'lon': 70.9288, 'metro': False},
    {'code': 'AII', 'name': 'Ajmer Junction', 'city': 'Ajmer / Pushkar', 'state': 'Rajasthan', 'zone': 'NWR', 'lat': 26.4563, 'lon': 74.6377, 'metro': False},
    {'code': 'BKN', 'name': 'Bikaner Junction', 'city': 'Bikaner', 'state': 'Rajasthan', 'zone': 'NWR', 'lat': 28.0176, 'lon': 73.3175, 'metro': False},
    {'code': 'SWM', 'name': 'Sawai Madhopur Junction', 'city': 'Ranthambore', 'state': 'Rajasthan', 'zone': 'WCR', 'lat': 26.0179, 'lon': 76.3556, 'metro': False},
    {'code': 'ABR', 'name': 'Abu Road', 'city': 'Mount Abu', 'state': 'Rajasthan', 'zone': 'NWR', 'lat': 24.4776, 'lon': 72.7796, 'metro': False},
    {'code': 'KOTA', 'name': 'Kota Junction', 'city': 'Kota / Bundi', 'state': 'Rajasthan', 'zone': 'WCR', 'lat': 25.2236, 'lon': 75.8819, 'metro': False},
    {'code': 'AGC', 'name': 'Agra Cantt', 'city': 'Agra', 'state': 'Uttar Pradesh', 'zone': 'NCR', 'lat': 27.1588, 'lon': 77.9901, 'metro': False},
    {'code': 'LKO', 'name': 'Lucknow Charbagh NR', 'city': 'Lucknow', 'state': 'Uttar Pradesh', 'zone': 'NR', 'lat': 26.8318, 'lon': 80.9191, 'metro': False},
    {'code': 'LJN', 'name': 'Lucknow Junction NER', 'city': 'Lucknow', 'state': 'Uttar Pradesh', 'zone': 'NER', 'lat': 26.8315, 'lon': 80.9165, 'metro': False},
    {'code': 'CNB', 'name': 'Kanpur Central', 'city': 'Kanpur', 'state': 'Uttar Pradesh', 'zone': 'NCR', 'lat': 26.4539, 'lon': 80.3510, 'metro': False},
    {'code': 'BSB', 'name': 'Varanasi Junction', 'city': 'Varanasi', 'state': 'Uttar Pradesh', 'zone': 'NR', 'lat': 25.3270, 'lon': 82.9866, 'metro': False},
    {'code': 'PRYJ', 'name': 'Prayagraj Junction', 'city': 'Prayagraj', 'state': 'Uttar Pradesh', 'zone': 'NCR', 'lat': 25.4455, 'lon': 81.8295, 'metro': False},
    {'code': 'AYC', 'name': 'Ayodhya Cantt', 'city': 'Ayodhya', 'state': 'Uttar Pradesh', 'zone': 'NR', 'lat': 26.7745, 'lon': 82.1388, 'metro': False},
    {'code': 'MTJ', 'name': 'Mathura Junction', 'city': 'Mathura / Vrindavan', 'state': 'Uttar Pradesh', 'zone': 'NCR', 'lat': 27.4767, 'lon': 77.6749, 'metro': False},
    {'code': 'VGLJ', 'name': 'Virangana Lakshmibai Jhansi', 'city': 'Jhansi / Orchha', 'state': 'Uttar Pradesh', 'zone': 'NCR', 'lat': 25.4426, 'lon': 78.5542, 'metro': False},
    {'code': 'GKP', 'name': 'Gorakhpur Junction', 'city': 'Gorakhpur / Kushinagar', 'state': 'Uttar Pradesh', 'zone': 'NER', 'lat': 26.7606, 'lon': 83.3819, 'metro': False},
    {'code': 'DDN', 'name': 'Dehradun Station', 'city': 'Dehradun / Mussoorie', 'state': 'Uttarakhand', 'zone': 'NR', 'lat': 30.3144, 'lon': 78.0332, 'metro': False},
    {'code': 'HW', 'name': 'Haridwar Junction', 'city': 'Haridwar', 'state': 'Uttarakhand', 'zone': 'NR', 'lat': 29.9477, 'lon': 78.1558, 'metro': False},
    {'code': 'RKSH', 'name': 'Yog Nagari Rishikesh', 'city': 'Rishikesh', 'state': 'Uttarakhand', 'zone': 'NR', 'lat': 30.0972, 'lon': 78.2845, 'metro': False},
    {'code': 'KGM', 'name': 'Kathgodam Station', 'city': 'Nainital / Haldwani', 'state': 'Uttarakhand', 'zone': 'NER', 'lat': 29.2666, 'lon': 79.5469, 'metro': False},
    {'code': 'RMR', 'name': 'Ramnagar Station', 'city': 'Jim Corbett', 'state': 'Uttarakhand', 'zone': 'NER', 'lat': 29.3935, 'lon': 79.1319, 'metro': False},
    {'code': 'CDG', 'name': 'Chandigarh Junction', 'city': 'Chandigarh', 'state': 'Chandigarh', 'zone': 'NR', 'lat': 30.7016, 'lon': 76.8214, 'metro': False},
    {'code': 'KLK', 'name': 'Kalka Station', 'city': 'Kalka / Shimla Railhead', 'state': 'Haryana', 'zone': 'NR', 'lat': 30.8380, 'lon': 76.9351, 'metro': False},
    {'code': 'SML', 'name': 'Shimla Narrow Gauge', 'city': 'Shimla', 'state': 'Himachal Pradesh', 'zone': 'NR', 'lat': 31.1033, 'lon': 77.1561, 'metro': False},
    {'code': 'ASR', 'name': 'Amritsar Junction', 'city': 'Amritsar', 'state': 'Punjab', 'zone': 'NR', 'lat': 31.6331, 'lon': 74.8673, 'metro': False},
    {'code': 'LDH', 'name': 'Ludhiana Junction', 'city': 'Ludhiana', 'state': 'Punjab', 'zone': 'NR', 'lat': 30.9122, 'lon': 75.8492, 'metro': False},
    {'code': 'PTK', 'name': 'Pathankot Junction', 'city': 'Pathankot / Dalhousie / Dharamshala', 'state': 'Punjab', 'zone': 'NR', 'lat': 32.2738, 'lon': 75.6524, 'metro': False},
    {'code': 'JAT', 'name': 'Jammu Tawi', 'city': 'Jammu', 'state': 'Jammu and Kashmir', 'zone': 'NR', 'lat': 32.7069, 'lon': 74.8794, 'metro': False},
    {'code': 'SVDK', 'name': 'Shri Mata Vaishno Devi Katra', 'city': 'Katra', 'state': 'Jammu and Kashmir', 'zone': 'NR', 'lat': 32.9873, 'lon': 74.9481, 'metro': False},
    {'code': 'BPL', 'name': 'Bhopal Junction', 'city': 'Bhopal', 'state': 'Madhya Pradesh', 'zone': 'WCR', 'lat': 23.2683, 'lon': 77.4136, 'metro': False},
    {'code': 'RKMP', 'name': 'Rani Kamalapati (Habibganj)', 'city': 'Bhopal', 'state': 'Madhya Pradesh', 'zone': 'WCR', 'lat': 23.2295, 'lon': 77.4375, 'metro': False},
    {'code': 'INDB', 'name': 'Indore Junction', 'city': 'Indore', 'state': 'Madhya Pradesh', 'zone': 'WR', 'lat': 22.7166, 'lon': 75.8693, 'metro': False},
    {'code': 'UJN', 'name': 'Ujjain Junction', 'city': 'Ujjain', 'state': 'Madhya Pradesh', 'zone': 'WR', 'lat': 23.1793, 'lon': 75.7849, 'metro': False},
    {'code': 'JBP', 'name': 'Jabalpur Junction', 'city': 'Jabalpur / Bhedaghat', 'state': 'Madhya Pradesh', 'zone': 'WCR', 'lat': 23.1653, 'lon': 79.9506, 'metro': False},
    {'code': 'GWL', 'name': 'Gwalior Junction', 'city': 'Gwalior', 'state': 'Madhya Pradesh', 'zone': 'NCR', 'lat': 26.2145, 'lon': 78.1793, 'metro': False},
    {'code': 'KURJ', 'name': 'Khajuraho Station', 'city': 'Khajuraho', 'state': 'Madhya Pradesh', 'zone': 'NCR', 'lat': 24.8126, 'lon': 79.9367, 'metro': False},
    {'code': 'PNBE', 'name': 'Patna Junction', 'city': 'Patna', 'state': 'Bihar', 'zone': 'ECR', 'lat': 25.6033, 'lon': 85.1371, 'metro': False},
    {'code': 'GAYA', 'name': 'Gaya Junction', 'city': 'Gaya / Bodh Gaya', 'state': 'Bihar', 'zone': 'ECR', 'lat': 24.8031, 'lon': 85.0005, 'metro': False},
    {'code': 'RNC', 'name': 'Ranchi Junction', 'city': 'Ranchi', 'state': 'Jharkhand', 'zone': 'SER', 'lat': 23.3504, 'lon': 85.3352, 'metro': False},
    {'code': 'TATA', 'name': 'Tatanagar Junction', 'city': 'Jamshedpur', 'state': 'Jharkhand', 'zone': 'SER', 'lat': 22.7689, 'lon': 86.1972, 'metro': False},
    {'code': 'JSME', 'name': 'Jasidih Junction', 'city': 'Deoghar', 'state': 'Jharkhand', 'zone': 'ER', 'lat': 24.5141, 'lon': 86.6476, 'metro': False},
    {'code': 'R', 'name': 'Raipur Junction', 'city': 'Raipur', 'state': 'Chhattisgarh', 'zone': 'SECR', 'lat': 21.2571, 'lon': 81.6295, 'metro': False},
    {'code': 'BBS', 'name': 'Bhubaneswar Station', 'city': 'Bhubaneswar', 'state': 'Odisha', 'zone': 'ECoR', 'lat': 20.2662, 'lon': 85.8434, 'metro': False},
    {'code': 'PURI', 'name': 'Puri Terminus', 'city': 'Puri / Konark', 'state': 'Odisha', 'zone': 'ECoR', 'lat': 19.8077, 'lon': 85.8390, 'metro': False},
    {'code': 'NJP', 'name': 'New Jalpaiguri Junction', 'city': 'Siliguri / Darjeeling / Gangtok', 'state': 'West Bengal', 'zone': 'NFR', 'lat': 26.6836, 'lon': 88.4426, 'metro': False},
    {'code': 'GHY', 'name': 'Guwahati Junction', 'city': 'Guwahati / Shillong', 'state': 'Assam', 'zone': 'NFR', 'lat': 26.1820, 'lon': 91.7510, 'metro': False},
    {'code': 'DBRG', 'name': 'Dibrugarh Station', 'city': 'Dibrugarh', 'state': 'Assam', 'zone': 'NFR', 'lat': 27.4793, 'lon': 94.9462, 'metro': False},
    {'code': 'AGTL', 'name': 'Agartala Station', 'city': 'Agartala', 'state': 'Tripura', 'zone': 'NFR', 'lat': 23.7975, 'lon': 91.2817, 'metro': False},
    {'code': 'DMV', 'name': 'Dimapur Station', 'city': 'Dimapur / Kohima', 'state': 'Nagaland', 'zone': 'NFR', 'lat': 25.9089, 'lon': 93.7294, 'metro': False},
    {'code': 'VSKP', 'name': 'Visakhapatnam Junction', 'city': 'Visakhapatnam', 'state': 'Andhra Pradesh', 'zone': 'ECoR', 'lat': 17.7219, 'lon': 83.2902, 'metro': False},
    {'code': 'BZA', 'name': 'Vijayawada Junction', 'city': 'Vijayawada', 'state': 'Andhra Pradesh', 'zone': 'SCR', 'lat': 16.5186, 'lon': 80.6199, 'metro': False},
    {'code': 'TPTY', 'name': 'Tirupati Station', 'city': 'Tirupati', 'state': 'Andhra Pradesh', 'zone': 'SCR', 'lat': 13.6285, 'lon': 79.4200, 'metro': False},
    {'code': 'WL', 'name': 'Warangal Station', 'city': 'Warangal', 'state': 'Telangana', 'zone': 'SCR', 'lat': 17.9718, 'lon': 79.6079, 'metro': False},
    {'code': 'MDU', 'name': 'Madurai Junction', 'city': 'Madurai', 'state': 'Tamil Nadu', 'zone': 'SR', 'lat': 9.9195, 'lon': 78.1112, 'metro': False},
    {'code': 'CBE', 'name': 'Coimbatore Junction', 'city': 'Coimbatore / Ooty', 'state': 'Tamil Nadu', 'zone': 'SR', 'lat': 10.9969, 'lon': 76.9668, 'metro': False},
    {'code': 'MTP', 'name': 'Mettupalayam Station', 'city': 'Ooty Railhead / Coonoor', 'state': 'Tamil Nadu', 'zone': 'SR', 'lat': 11.2989, 'lon': 76.9355, 'metro': False},
    {'code': 'TPJ', 'name': 'Tiruchirappalli Junction', 'city': 'Tiruchirappalli', 'state': 'Tamil Nadu', 'zone': 'SR', 'lat': 10.7939, 'lon': 78.6852, 'metro': False},
    {'code': 'RMM', 'name': 'Rameswaram Station', 'city': 'Rameswaram', 'state': 'Tamil Nadu', 'zone': 'SR', 'lat': 9.2833, 'lon': 79.3106, 'metro': False},
    {'code': 'CAPE', 'name': 'Kanniyakumari Station', 'city': 'Kanniyakumari', 'state': 'Tamil Nadu', 'zone': 'SR', 'lat': 8.0847, 'lon': 77.5473, 'metro': False},
    {'code': 'PDY', 'name': 'Puducherry Station', 'city': 'Puducherry', 'state': 'Puducherry', 'zone': 'SR', 'lat': 11.9267, 'lon': 79.8286, 'metro': False},
    {'code': 'ERS', 'name': 'Ernakulam Junction (South)', 'city': 'Kochi', 'state': 'Kerala', 'zone': 'SR', 'lat': 9.9693, 'lon': 76.2909, 'metro': False},
    {'code': 'ERN', 'name': 'Ernakulam Town (North)', 'city': 'Kochi', 'state': 'Kerala', 'zone': 'SR', 'lat': 9.9917, 'lon': 76.2877, 'metro': False},
    {'code': 'AWY', 'name': 'Aluva Station', 'city': 'Kochi / Munnar Railhead', 'state': 'Kerala', 'zone': 'SR', 'lat': 10.1066, 'lon': 76.3563, 'metro': False},
    {'code': 'ALLP', 'name': 'Alappuzha Station', 'city': 'Alleppey', 'state': 'Kerala', 'zone': 'SR', 'lat': 9.4905, 'lon': 76.3228, 'metro': False},
    {'code': 'KTYM', 'name': 'Kottayam Station', 'city': 'Kottayam / Kumarakom / Thekkady', 'state': 'Kerala', 'zone': 'SR', 'lat': 9.5931, 'lon': 76.5326, 'metro': False},
    {'code': 'TVC', 'name': 'Thiruvananthapuram Central', 'city': 'Thiruvananthapuram / Kovalam', 'state': 'Kerala', 'zone': 'SR', 'lat': 8.4875, 'lon': 76.9525, 'metro': False},
    {'code': 'KCVL', 'name': 'Kochuveli Terminus', 'city': 'Thiruvananthapuram', 'state': 'Kerala', 'zone': 'SR', 'lat': 8.5236, 'lon': 76.9061, 'metro': False},
    {'code': 'DVD', 'name': 'Duvvada Junction', 'city': 'Visakhapatnam', 'state': 'Andhra Pradesh', 'zone': 'ECoR', 'lat': 17.7023, 'lon': 83.1494, 'metro': False},
    {'code': 'CLT', 'name': 'Kozhikode Station', 'city': 'Kozhikode / Wayanad', 'state': 'Kerala', 'zone': 'SR', 'lat': 11.2469, 'lon': 75.7810, 'metro': False},
    {'code': 'MYS', 'name': 'Mysuru Junction', 'city': 'Mysuru / Coorg', 'state': 'Karnataka', 'zone': 'SWR', 'lat': 12.3168, 'lon': 76.6458, 'metro': False},
    {'code': 'HPT', 'name': 'Hosapete Junction', 'city': 'Hampi', 'state': 'Karnataka', 'zone': 'SWR', 'lat': 15.2747, 'lon': 76.3929, 'metro': False},
    {'code': 'MAQ', 'name': 'Mangaluru Central', 'city': 'Mangaluru', 'state': 'Karnataka', 'zone': 'SR', 'lat': 12.8633, 'lon': 74.8424, 'metro': False},
    {'code': 'UBL', 'name': 'Hubballi Junction', 'city': 'Hubballi', 'state': 'Karnataka', 'zone': 'SWR', 'lat': 15.3448, 'lon': 75.1497, 'metro': False},
    {'code': 'UD', 'name': 'Udupi Station', 'city': 'Udupi', 'state': 'Karnataka', 'zone': 'KR', 'lat': 13.3474, 'lon': 74.7694, 'metro': False},
    {'code': 'GOK', 'name': 'Gokarna Road', 'city': 'Gokarna', 'state': 'Karnataka', 'zone': 'KR', 'lat': 14.5446, 'lon': 74.3828, 'metro': False},
]


def _haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(min(1.0, a))), 1)


_STATION_SEARCH_CACHE = OrderedDict()
_STATION_SEARCH_LOCK = Lock()
_STATION_CACHE_MAX = 256


def search_stations(query='', lat=None, lon=None, limit=14):
    raw_q = (query or '').strip()
    cache_key = (
        raw_q.lower(),
        round(lat, 3) if lat is not None else None,
        round(lon, 3) if lon is not None else None,
        limit,
    )
    with _STATION_SEARCH_LOCK:
        cached = _STATION_SEARCH_CACHE.get(cache_key)
        if cached is not None:
            _STATION_SEARCH_CACHE.move_to_end(cache_key)
            return {
                'stations': [dict(s) for s in cached['stations']],
                'source': cached['source'],
                'total_catalog': cached['total_catalog'],
            }

    paren_code = re.search(r'\(([A-Z]{2,5})\)\s*$', raw_q)
    if paren_code and len(raw_q) > 7:
        q = paren_code.group(1).lower()
    else:
        q = raw_q.lower()

    terms = expand_query_terms(q) if q else []
    scored = []
    for st in RAIL_STATIONS:
        dist = _haversine_km(lat, lon, st['lat'], st['lon']) if lat is not None and lon is not None else None
        if not terms:
            score = 100 if st.get('metro') else 60
            scored.append({**st, 'distance_km': dist, '_score': score})
            continue

        code_l = st['code'].lower()
        name_l = st['name'].lower()
        city_l = st['city'].lower()
        state_l = st['state'].lower()

        best_score = 0
        for idx_t, t in enumerate(terms):
            bonus = 4 if idx_t == 0 else 0
            s = 0
            if code_l == t:
                s = 155
            elif len(t) <= 5 and code_l.startswith(t):
                s = 125
            elif city_l == t:
                s = 115
            elif city_l.startswith(t):
                s = 105
            elif t in city_l or t in name_l:
                s = 85
            elif t in state_l:
                s = 60
            if s > 0:
                best_score = max(best_score, s + bonus)

        if best_score > 0:
            if st.get('metro'):
                best_score += 8
            scored.append({**st, 'distance_km': dist, '_score': best_score})

    if terms and not scored and len(q) >= 4:
        for st in RAIL_STATIONS:
            fz = fuzzy_token_score(q, [st['city'], st['name']], threshold=0.78)
            if fz > 0:
                score = fz + (8 if st.get('metro') else 0)
                dist = _haversine_km(lat, lon, st['lat'], st['lon']) if lat is not None and lon is not None else None
                scored.append({**st, 'distance_km': dist, '_score': score})

    scored.sort(key=lambda x: (-x['_score'], x['distance_km'] if x['distance_km'] is not None else 99999, x['city'], x['code']))
    results = [{k: v for k, v in item.items() if k != '_score'} for item in scored[:limit]]
    payload = {'stations': results, 'source': 'Open Indian Railways Station Directory', 'total_catalog': len(RAIL_STATIONS)}
    with _STATION_SEARCH_LOCK:
        _STATION_SEARCH_CACHE[cache_key] = payload
        _STATION_SEARCH_CACHE.move_to_end(cache_key)
        if len(_STATION_SEARCH_CACHE) > _STATION_CACHE_MAX:
            _STATION_SEARCH_CACHE.popitem(last=False)
    return {
        'stations': [dict(s) for s in results],
        'source': payload['source'],
        'total_catalog': payload['total_catalog'],
    }


DEFAULT_RAILCORE_BASE_URL = 'https://ir.railcore.tech/v1'
_RAIL_CACHE = {}
RAIL_ROUTE_CACHE_TTL_SECONDS = 300
RAIL_LIVE_CACHE_TTL_SECONDS = 45


def clear_rail_cache():
    _RAIL_CACHE.clear()


def infer_train_category(name='', train_type=''):
    t_code = (train_type or '').upper().strip()
    lower = (name or '').lower()
    if t_code in ('VB', 'VANDE_BHARAT', 'VANDE BHARAT') or 'vande bharat' in lower:
        return 'Vande Bharat'
    if t_code in ('SHATABDI', 'JAN_SHATABDI', 'SHT') or 'shatabdi' in lower:
        return 'Shatabdi'
    if t_code in ('RAJ', 'RAJDHANI') or 'rajdhani' in lower:
        return 'Rajdhani'
    if t_code in ('DUR', 'DURONTO') or 'duronto' in lower:
        return 'Duronto'
    if (
        t_code in ('SF', 'EXP', 'EXPRESS', 'MAIL', 'HUMSAFAR', 'GARIB_RATH', 'TEJAS', 'AC_EXP', 'SUPERFAST')
        or any(k in lower for k in ('express', 'exp', 'mail', 'superfast', 'sf ', 'humsafar', 'tejas', 'sampark'))
    ):
        return 'Express'
    return 'Other'


def _safe_quota_headers(headers):
    if not headers:
        return {}
    out = {}
    for hdr, out_key in (
        ('X-RailCore-Plan', 'plan'),
        ('X-RailCore-Credits-Cost', 'credits_cost'),
        ('X-RailCore-Credits-Remaining', 'credits_remaining'),
        ('X-RailCore-RateLimit-Remaining', 'rate_limit_remaining'),
        ('X-RailCore-RateLimit-Day-Remaining', 'daily_limit_remaining'),
        ('X-RailCore-Confidence', 'confidence'),
    ):
        val = headers.get(hdr)
        if val is not None:
            out[out_key] = val
    return out


def _map_railcore_error(http_status, error_obj, default_msg):
    code = str((error_obj or {}).get('code') or '').upper()
    msg = str((error_obj or {}).get('message') or '').strip() or default_msg
    category = str((error_obj or {}).get('category') or '').upper()

    if http_status == 401 or code in (
        'MISSING_API_KEY', 'INVALID_API_KEY', 'API_KEY_DISABLED',
        'API_KEY_EXPIRED', 'AMBIGUOUS_API_KEY', 'SIGNATURE_INVALID',
    ) or category == 'AUTH':
        return 'invalid_credentials', 'RailCore API credentials are invalid, disabled, or rejected.', 401
    if http_status == 402 or code == 'CREDITS_EXHAUSTED' or category == 'QUOTA':
        return 'quota_exceeded', msg or 'RailCore monthly free-plan quota has been reached.', 402
    if http_status == 403 or code == 'SCOPE_MISSING' or category == 'FORBIDDEN':
        return 'plan_or_scope_restricted', msg or 'This endpoint or feature is outside the current RailCore API key scope/plan.', 403
    if http_status == 429 or code == 'RATE_LIMITED' or category == 'RATE_LIMIT':
        return 'rate_limited', msg or 'RailCore API rate limit exceeded. Please wait briefly before retrying.', 429
    if http_status in (400, 422) or code == 'VALIDATION_ERROR' or category == 'VALIDATION':
        return 'validation_error', msg, http_status if http_status in (400, 422) else 400
    if http_status in (404, 409, 410) or code in ('NO_TRAINS_FOUND', 'STATION_NOT_FOUND', 'TRAIN_NOT_FOUND') or category == 'NOT_FOUND':
        return 'not_found', msg, 404
    if http_status == 503 or code in ('UPSTREAM_UNAVAILABLE', 'UPSTREAM_TIMEOUT', 'METERING_UNAVAILABLE') or category == 'UPSTREAM':
        return 'upstream_unavailable', msg or 'RailCore upstream railway feed is temporarily unavailable.', 503
    return 'unavailable', msg, http_status or 503


def _railcore_config():
    api_key = os.getenv('RAIL_API_KEY', '').strip()
    base_url = (os.getenv('RAIL_API_BASE_URL', '') or DEFAULT_RAILCORE_BASE_URL).strip()
    if not api_key or api_key.startswith(('your_', 'your-')):
        return None, base_url
    return api_key, base_url.rstrip('/')


def _railcore_request(path, params=None, cache_ttl=RAIL_ROUTE_CACHE_TTL_SECONDS):
    """Execute a documented GET call against RailCore v1 with strict response/error envelope parsing."""
    api_key, base_url = _railcore_config()
    if not api_key:
        return {
            'ok': False,
            'configured': False,
            'error_type': 'not_configured',
            'error_code': 'NOT_CONFIGURED',
            'error': 'RailCore Indian Railways API credentials (RAIL_API_KEY) are not configured on this server. Use the official IRCTC & NTES links below.',
            'http_status': 200,
            'data': None,
            'meta': {},
            'rate_limits': {},
            'cached': False,
        }

    clean_params = {k: v for k, v in (params or {}).items() if v is not None and str(v).strip() != ''}
    cache_key = f"{path}?{urlencode(sorted(clean_params.items()))}"
    now = time.time()
    if cache_ttl > 0:
        cached_entry = _RAIL_CACHE.get(cache_key)
        if cached_entry and (now - cached_entry['ts']) < cache_ttl:
            return {**cached_entry['result'], 'cached': True}

    url = f"{base_url}{path}"
    if clean_params:
        url = f"{url}?{urlencode(clean_params)}"

    # Send X-RailCore-Key exclusively (never multiple auth headers, never log headers/key).
    req = Request(
        url,
        headers={
            'Accept': 'application/json',
            'User-Agent': 'TripDNA-Rail/2.0',
            'X-RailCore-Key': api_key,
        },
        method='GET',
    )

    raw_body = None
    http_status = 200
    resp_headers = {}
    try:
        with urlopen(req, timeout=18) as resp:
            http_status = getattr(resp, 'status', 200)
            resp_headers = _safe_quota_headers(resp.headers)
            raw_body = json.load(resp)
    except HTTPError as exc:
        http_status = exc.code
        resp_headers = _safe_quota_headers(exc.headers)
        try:
            raw_body = json.loads(exc.read().decode('utf-8', 'ignore'))
        except Exception:
            raw_body = {}
        err_obj = raw_body.get('error') if isinstance(raw_body, dict) else {}
        meta_obj = raw_body.get('meta') if isinstance(raw_body, dict) else {}
        err_type, err_msg, mapped_status = _map_railcore_error(
            http_status, err_obj, f'RailCore request failed with HTTP {http_status}.'
        )
        return {
            'ok': False,
            'configured': True,
            'error_type': err_type,
            'error_code': (err_obj or {}).get('code') or f'HTTP_{http_status}',
            'error': err_msg,
            'http_status': mapped_status,
            'data': None,
            'meta': meta_obj or {},
            'rate_limits': resp_headers,
            'cached': False,
        }
    except (URLError, TimeoutError, ValueError, OSError):
        return {
            'ok': False,
            'configured': True,
            'error_type': 'network_error',
            'error_code': 'NETWORK_ERROR',
            'error': 'Unable to reach RailCore API due to a network error or timeout. Use official IRCTC or NTES enquiry links.',
            'http_status': 503,
            'data': None,
            'meta': {},
            'rate_limits': {},
            'cached': False,
        }

    if not isinstance(raw_body, dict):
        return {
            'ok': False,
            'configured': True,
            'error_type': 'unavailable',
            'error_code': 'INVALID_RESPONSE',
            'error': 'Unexpected non-JSON response format from RailCore.',
            'http_status': 502,
            'data': None,
            'meta': {},
            'rate_limits': resp_headers,
            'cached': False,
        }

    # RailCore envelope: inspect `success` before reading `data` or `error`
    meta_obj = raw_body.get('meta') if isinstance(raw_body.get('meta'), dict) else {}
    if raw_body.get('success') is False:
        err_obj = raw_body.get('error') if isinstance(raw_body.get('error'), dict) else {}
        err_type, err_msg, mapped_status = _map_railcore_error(
            http_status, err_obj, 'RailCore returned an unsuccessful response.'
        )
        return {
            'ok': False,
            'configured': True,
            'error_type': err_type,
            'error_code': err_obj.get('code') or 'PROVIDER_ERROR',
            'error': err_msg,
            'http_status': mapped_status,
            'data': None,
            'meta': meta_obj,
            'rate_limits': resp_headers,
            'cached': False,
        }

    data_obj = raw_body.get('data') if 'data' in raw_body else raw_body
    result = {
        'ok': True,
        'configured': True,
        'error_type': None,
        'error_code': None,
        'error': None,
        'http_status': 200,
        'data': data_obj,
        'meta': meta_obj,
        'rate_limits': resp_headers,
        'cached': False,
    }
    if cache_ttl > 0 and data_obj is not None:
        _RAIL_CACHE[cache_key] = {'ts': now, 'result': result}
    return result


def _validate_station_code(code):
    val = (code or '').upper().strip()
    return val if re.fullmatch(r'[A-Z0-9]{2,6}', val) else None


def _validate_train_number(num):
    val = (num or '').upper().strip()
    return val if re.fullmatch(r'[A-Z0-9]{4,6}', val) else None


def _map_availability_summary(summary_list):
    fares_by_class = {}
    availability = {}
    if not isinstance(summary_list, list):
        return fares_by_class, availability
    for item in summary_list:
        if not isinstance(item, dict):
            continue
        cls = item.get('class_code') or item.get('class')
        if not cls:
            continue
        cls = str(cls).upper().strip()
        if item.get('fare') is not None:
            try:
                fares_by_class[cls] = int(round(float(item['fare'])))
            except (TypeError, ValueError):
                pass
        status_text = item.get('text') or item.get('status')
        if status_text:
            updated = item.get('last_updated_at')
            availability[cls] = f"{status_text}" + (f" (as of {updated[:16].replace('T', ' ')})" if updated else '')
    return fares_by_class, availability


def search_trains(origin_code, dest_code, journey_date, quota='GN', match='city'):
    """Query RailCore GET /v1/routes/trains and normalize official schedule & compact summary."""
    src = _validate_station_code(origin_code)
    dst = _validate_station_code(dest_code)
    if not src or not dst or src == dst:
        return {
            'status': 'invalid',
            'configured': False,
            'error_type': 'validation_error',
            'error': 'Select two different valid Indian railway station codes (e.g. NDLS and MMCT).',
            'trains': [],
            'official_links': OFFICIAL_RAIL_LINKS,
        }, 400
    try:
        j_date = date.fromisoformat(str(journey_date))
        if j_date < date.today():
            raise ValueError()
    except (ValueError, TypeError):
        return {
            'status': 'invalid',
            'configured': False,
            'error_type': 'validation_error',
            'error': 'Select a valid today or future journey date.',
            'trains': [],
            'official_links': OFFICIAL_RAIL_LINKS,
        }, 400

    clean_quota = (quota or 'GN').upper().strip()
    if clean_quota not in ('GN', 'TQ', 'LD', 'SS', 'PT'):
        clean_quota = 'GN'
    clean_match = (match or 'city').lower().strip()
    if clean_quota not in ('GN', 'TQ', 'LD', 'SS', 'PT'):
        clean_quota = 'GN'
    if clean_match not in ('city', 'station'):
        clean_match = 'city'

    res = _railcore_request(
        '/routes/trains',
        params={
            'from': src,
            'to': dst,
            'date': j_date.isoformat(),
            'quota': clean_quota,
            'match': clean_match,
        },
        cache_ttl=RAIL_ROUTE_CACHE_TTL_SECONDS,
    )

    fetched_at = datetime.now(timezone.utc).isoformat()
    if not res['ok']:
        if res['error_type'] == 'not_found' and res.get('error_code') == 'NO_TRAINS_FOUND':
            return {
                'status': 'empty',
                'configured': True,
                'source': 'RailCore Indian Railways API',
                'origin': src,
                'destination': dst,
                'journey_date': j_date.isoformat(),
                'quota': clean_quota,
                'matched_by': clean_match,
                'trains': [],
                'message': res['error'],
                'meta': res['meta'],
                'rate_limits': res['rate_limits'],
                'official_links': OFFICIAL_RAIL_LINKS,
                'fetched_at': fetched_at,
            }, 200
        return {
            'status': 'unavailable',
            'configured': res['configured'],
            'error_type': res['error_type'],
            'error_code': res['error_code'],
            'source': 'RailCore API Not Configured' if not res['configured'] else 'RailCore Indian Railways API',
            'error': res['error'],
            'origin': src,
            'destination': dst,
            'journey_date': j_date.isoformat(),
            'quota': clean_quota,
            'trains': [],
            'meta': res['meta'],
            'rate_limits': res['rate_limits'],
            'official_links': OFFICIAL_RAIL_LINKS,
            'fetched_at': fetched_at,
        }, res['http_status']

    data_obj = res['data'] if isinstance(res['data'], dict) else {}
    raw_list = data_obj.get('trains') if isinstance(data_obj.get('trains'), list) else (
        res['data'] if isinstance(res['data'], list) else []
    )

    trains = []
    for item in (raw_list or [])[:60]:
        if not isinstance(item, dict):
            continue
        t_num = str(item.get('train_number') or item.get('trainNumber') or '').strip()
        t_short = str(item.get('train_name') or item.get('trainName') or '').strip()
        t_ext = str(item.get('extended_train_name') or '').strip()
        display_name = t_ext or t_short
        if not display_name or not t_num:
            continue

        fares_by_class, availability = _map_availability_summary(item.get('availability_summary'))
        if isinstance(item.get('fares_by_class'), dict):
            fares_by_class.update(item['fares_by_class'])
        if isinstance(item.get('availability'), dict):
            availability.update(item['availability'])

        classes = item.get('classes') or item.get('class_type') or []
        if not isinstance(classes, list):
            classes = []

        trains.append({
            'train_number': t_num,
            'train_name': display_name,
            'short_train_name': t_short or display_name,
            'train_type': item.get('train_type') or '',
            'category': item.get('category') or infer_train_category(display_name, item.get('train_type') or ''),
            'origin_station': item.get('from_station_code') or item.get('from') or src,
            'origin_station_name': item.get('from_station_name') or '',
            'dest_station': item.get('to_station_code') or item.get('to') or dst,
            'dest_station_name': item.get('to_station_name') or '',
            'departure_time': item.get('departure_time') or item.get('from_std') or '',
            'arrival_time': item.get('arrival_time') or item.get('to_sta') or '',
            'duration_minutes': int(item.get('duration_minutes') or 0),
            'distance_km': item.get('distance_km'),
            'classes': classes,
            'running_days': item.get('running_days') or [],
            'has_pantry': item.get('has_pantry'),
            'fares_by_class': fares_by_class,
            'availability': availability,
            'availability_note': 'Seat availability requires Starter+ or IRCTC check; compact summary shown when returned.' if not availability else None,
            'source': 'RailCore Indian Railways API',
            'status': 'live',
        })

    return {
        'status': 'live' if trains else 'empty',
        'configured': True,
        'cached': res['cached'],
        'source': 'RailCore Indian Railways API',
        'origin': data_obj.get('from_station_code') or src,
        'destination': data_obj.get('to_station_code') or dst,
        'journey_date': data_obj.get('journey_date') or j_date.isoformat(),
        'quota': data_obj.get('quota') or clean_quota,
        'matched_by': data_obj.get('matched_by') or clean_match,
        'trains': trains,
        'meta': res['meta'],
        'rate_limits': res['rate_limits'],
        'official_links': OFFICIAL_RAIL_LINKS,
        'fetched_at': fetched_at,
    }, 200


def get_train_schedule(train_number, include_intermediate=False):
    """Query RailCore GET /v1/trains/{train_number}/schedule."""
    num = _validate_train_number(train_number)
    if not num:
        return {
            'status': 'invalid',
            'error_type': 'validation_error',
            'error': 'Valid 4-6 character train number is required.',
            'official_links': OFFICIAL_RAIL_LINKS,
        }, 400

    res = _railcore_request(
        f'/trains/{num}/schedule',
        params={'include_intermediate': 'true' if include_intermediate else 'false'},
        cache_ttl=RAIL_ROUTE_CACHE_TTL_SECONDS,
    )
    fetched_at = datetime.now(timezone.utc).isoformat()
    if not res['ok']:
        return {
            'status': 'unavailable',
            'configured': res['configured'],
            'error_type': res['error_type'],
            'error_code': res['error_code'],
            'error': res['error'],
            'meta': res['meta'],
            'rate_limits': res['rate_limits'],
            'official_links': OFFICIAL_RAIL_LINKS,
            'fetched_at': fetched_at,
        }, res['http_status']

    data_obj = res['data'] if isinstance(res['data'], dict) else {}
    return {
        'status': 'live',
        'configured': True,
        'cached': res['cached'],
        'source': 'RailCore Indian Railways API',
        'schedule': {
            'train_number': data_obj.get('train_number') or num,
            'train_name': data_obj.get('train_name') or '',
            'source_station_code': data_obj.get('source_station_code') or '',
            'destination_station_code': data_obj.get('destination_station_code') or '',
            'running_days': data_obj.get('running_days') or [],
            'classes': data_obj.get('classes') or [],
            'total_duration_minutes': data_obj.get('total_duration_minutes'),
            'distance_km': data_obj.get('distance_km'),
            'catering': data_obj.get('catering'),
            'pantry': data_obj.get('pantry'),
            'rake_type': data_obj.get('rake_type'),
            'stops': data_obj.get('stops') or [],
        },
        'meta': res['meta'],
        'rate_limits': res['rate_limits'],
        'official_links': OFFICIAL_RAIL_LINKS,
        'fetched_at': fetched_at,
    }, 200


def get_fare_estimate(train_number, from_code, to_code, travel_class=None, quota='GN'):
    """Query RailCore GET /v1/fares/estimate for a specific train & route segment."""
    num = _validate_train_number(train_number)
    src = _validate_station_code(from_code)
    dst = _validate_station_code(to_code)
    if not num or not src or not dst or src == dst:
        return {
            'status': 'invalid',
            'error_type': 'validation_error',
            'error': 'Provide a valid train_number and distinct from/to station codes.',
            'official_links': OFFICIAL_RAIL_LINKS,
        }, 400

    clean_quota = (quota or 'GN').upper().strip()
    if clean_quota not in ('GN', 'TQ'):
        clean_quota = 'GN'

    params = {'train_number': num, 'from': src, 'to': dst, 'quota': clean_quota}
    if travel_class and str(travel_class).strip():
        params['class'] = str(travel_class).upper().strip()

    res = _railcore_request('/fares/estimate', params=params, cache_ttl=RAIL_ROUTE_CACHE_TTL_SECONDS)
    fetched_at = datetime.now(timezone.utc).isoformat()
    if not res['ok']:
        return {
            'status': 'unavailable',
            'configured': res['configured'],
            'error_type': res['error_type'],
            'error_code': res['error_code'],
            'error': res['error'],
            'meta': res['meta'],
            'rate_limits': res['rate_limits'],
            'official_links': OFFICIAL_RAIL_LINKS,
            'fetched_at': fetched_at,
        }, res['http_status']

    data_obj = res['data'] if isinstance(res['data'], dict) else {}
    fares_raw = data_obj.get('fares') if isinstance(data_obj.get('fares'), list) else []
    fares_by_class = {}
    for row in fares_raw:
        if not isinstance(row, dict):
            continue
        cls = str(row.get('class_code') or row.get('class') or '').upper().strip()
        if cls and row.get('fare') is not None:
            try:
                fares_by_class[cls] = int(round(float(row['fare'])))
            except (TypeError, ValueError):
                pass

    return {
        'status': 'live',
        'configured': True,
        'cached': res['cached'],
        'source': 'RailCore Indian Railways API',
        'train_number': data_obj.get('train_number') or num,
        'from_station_code': data_obj.get('from_station_code') or src,
        'to_station_code': data_obj.get('to_station_code') or dst,
        'quota': data_obj.get('quota') or clean_quota,
        'fares': fares_raw,
        'fares_by_class': fares_by_class,
        'meta': res['meta'],
        'rate_limits': res['rate_limits'],
        'official_links': OFFICIAL_RAIL_LINKS,
        'fetched_at': fetched_at,
    }, 200


def search_route_fares(from_code, to_code, journey_date, quota='GN'):
    """Query RailCore GET /v1/fares/search for bulk route fare comparison (1 credit)."""
    src = _validate_station_code(from_code)
    dst = _validate_station_code(to_code)
    if not src or not dst or src == dst:
        return {
            'status': 'invalid',
            'error_type': 'validation_error',
            'error': 'Provide two different valid station codes (from, to).',
            'official_links': OFFICIAL_RAIL_LINKS,
        }, 400
    try:
        j_date = date.fromisoformat(str(journey_date))
        if j_date < date.today():
            raise ValueError()
    except (ValueError, TypeError):
        return {
            'status': 'invalid',
            'error_type': 'validation_error',
            'error': 'Select a valid today or future journey date.',
            'official_links': OFFICIAL_RAIL_LINKS,
        }, 400

    clean_quota = (quota or 'GN').upper().strip()
    if clean_quota not in ('GN', 'TQ'):
        clean_quota = 'GN'

    res = _railcore_request(
        '/fares/search',
        params={'from': src, 'to': dst, 'date': j_date.isoformat(), 'quota': clean_quota},
        cache_ttl=RAIL_ROUTE_CACHE_TTL_SECONDS,
    )
    fetched_at = datetime.now(timezone.utc).isoformat()
    if not res['ok']:
        return {
            'status': 'unavailable',
            'configured': res['configured'],
            'error_type': res['error_type'],
            'error_code': res['error_code'],
            'error': res['error'],
            'fares_by_train': {},
            'trains': [],
            'meta': res['meta'],
            'rate_limits': res['rate_limits'],
            'official_links': OFFICIAL_RAIL_LINKS,
            'fetched_at': fetched_at,
        }, res['http_status']

    data_obj = res['data'] if isinstance(res['data'], dict) else {}
    trains_raw = data_obj.get('trains') if isinstance(data_obj.get('trains'), list) else []
    fares_by_train = {}
    for row in trains_raw:
        if not isinstance(row, dict):
            continue
        t_num = str(row.get('train_number') or '').strip()
        if not t_num:
            continue
        cls_map = {}
        for f in (row.get('fares') or []):
            if not isinstance(f, dict):
                continue
            cls = str(f.get('class_code') or f.get('class') or '').upper().strip()
            if cls and f.get('fare') is not None:
                try:
                    cls_map[cls] = int(round(float(f['fare'])))
                except (TypeError, ValueError):
                    pass
        if cls_map:
            fares_by_train[t_num] = cls_map

    return {
        'status': 'live',
        'configured': True,
        'cached': res['cached'],
        'source': 'RailCore Indian Railways API',
        'from_station_code': data_obj.get('from_station_code') or src,
        'to_station_code': data_obj.get('to_station_code') or dst,
        'journey_date': data_obj.get('journey_date') or j_date.isoformat(),
        'quota': data_obj.get('quota') or clean_quota,
        'trains': trains_raw,
        'fares_by_train': fares_by_train,
        'meta': res['meta'],
        'rate_limits': res['rate_limits'],
        'official_links': OFFICIAL_RAIL_LINKS,
        'fetched_at': fetched_at,
    }, 200


def get_live_train_status(train_number, journey_date=None, from_code=None, to_code=None):
    """Query RailCore GET /v1/trains/{train_number}/live for live running status."""
    num = _validate_train_number(train_number)
    if not num:
        return {
            'status': 'invalid',
            'error_type': 'validation_error',
            'error': 'Valid 4-6 character train number is required.',
            'official_links': OFFICIAL_RAIL_LINKS,
        }, 400

    params = {}
    if journey_date:
        try:
            date.fromisoformat(str(journey_date))
            params['date'] = str(journey_date)
        except ValueError:
            return {
                'status': 'invalid',
                'error_type': 'validation_error',
                'error': 'Date must be formatted YYYY-MM-DD.',
                'official_links': OFFICIAL_RAIL_LINKS,
            }, 400
    if from_code and _validate_station_code(from_code):
        params['from'] = _validate_station_code(from_code)
    if to_code and _validate_station_code(to_code):
        params['to'] = _validate_station_code(to_code)

    res = _railcore_request(
        f'/trains/{num}/live',
        params=params,
        cache_ttl=RAIL_LIVE_CACHE_TTL_SECONDS,
    )
    fetched_at = datetime.now(timezone.utc).isoformat()
    if not res['ok']:
        return {
            'status': 'unavailable',
            'configured': res['configured'],
            'error_type': res['error_type'],
            'error_code': res['error_code'],
            'error': res['error'],
            'meta': res['meta'],
            'rate_limits': res['rate_limits'],
            'official_links': OFFICIAL_RAIL_LINKS,
            'fetched_at': fetched_at,
        }, res['http_status']

    data_obj = res['data'] if isinstance(res['data'], dict) else {}
    return {
        'status': 'live',
        'configured': True,
        'cached': res['cached'],
        'source': 'RailCore Indian Railways API',
        'live_status': {
            'train_number': data_obj.get('train_number') or num,
            'train_name': data_obj.get('train_name') or '',
            'journey_date': data_obj.get('journey_date') or '',
            'source_station_code': data_obj.get('source_station_code') or '',
            'destination_station_code': data_obj.get('destination_station_code') or '',
            'run_status': data_obj.get('status') or '',
            'status_text': data_obj.get('status_text') or '',
            'delay_minutes': data_obj.get('delay_minutes'),
            'current_station_code': data_obj.get('current_station_code') or '',
            'current_station_name': data_obj.get('current_station_name') or '',
            'approaching_station_code': data_obj.get('approaching_station_code') or '',
            'approaching_station_name': data_obj.get('approaching_station_name') or '',
            'next_stop': data_obj.get('next_stop'),
            'eta_destination_at': data_obj.get('eta_destination_at'),
            'progress_percent': data_obj.get('progress_percent'),
            'distance_covered_km': data_obj.get('distance_covered_km'),
            'total_distance_km': data_obj.get('total_distance_km'),
            'cancellation': data_obj.get('cancellation'),
            'official_notice': data_obj.get('official_notice'),
            'stations': data_obj.get('stations') or [],
        },
        'meta': res['meta'],
        'rate_limits': res['rate_limits'],
        'official_links': OFFICIAL_RAIL_LINKS,
        'fetched_at': fetched_at,
    }, 200
