"""Indian domestic & international airport directory powered by OurAirports (Public Domain) + official airline redirect URLs."""
from collections import OrderedDict
import json
import math
import os
import re
from threading import Lock
from services.search_utils import expand_query_terms, fuzzy_token_score

COUNTRY_CODE_NAMES = {
    'IN': 'India', 'AE': 'United Arab Emirates', 'QA': 'Qatar', 'SG': 'Singapore',
    'TH': 'Thailand', 'MY': 'Malaysia', 'ID': 'Indonesia', 'MV': 'Maldives',
    'LK': 'Sri Lanka', 'NP': 'Nepal', 'OM': 'Oman', 'SA': 'Saudi Arabia',
    'GB': 'United Kingdom', 'FR': 'France', 'DE': 'Germany', 'NL': 'Netherlands',
    'CH': 'Switzerland', 'IT': 'Italy', 'TR': 'Türkiye', 'US': 'United States',
    'CA': 'Canada', 'JP': 'Japan', 'AU': 'Australia', 'KR': 'South Korea',
    'HK': 'Hong Kong', 'VN': 'Vietnam', 'BH': 'Bahrain', 'KW': 'Kuwait',
    'BD': 'Bangladesh', 'BT': 'Bhutan', 'EG': 'Egypt', 'ES': 'Spain',
}

IN_REGION_STATES = {
    'IN-AN': 'Andaman and Nicobar Islands', 'IN-AP': 'Andhra Pradesh', 'IN-AR': 'Arunachal Pradesh',
    'IN-AS': 'Assam', 'IN-BR': 'Bihar', 'IN-CH': 'Chandigarh', 'IN-CT': 'Chhattisgarh',
    'IN-DD': 'Dadra and Nagar Haveli and Daman and Diu', 'IN-DH': 'Dadra and Nagar Haveli and Daman and Diu',
    'IN-DL': 'Delhi', 'IN-DN': 'Dadra and Nagar Haveli and Daman and Diu', 'IN-GA': 'Goa',
    'IN-GJ': 'Gujarat', 'IN-HP': 'Himachal Pradesh', 'IN-HR': 'Haryana', 'IN-JH': 'Jharkhand',
    'IN-JK': 'Jammu and Kashmir', 'IN-KA': 'Karnataka', 'IN-KL': 'Kerala', 'IN-LA': 'Ladakh',
    'IN-LD': 'Lakshadweep', 'IN-MH': 'Maharashtra', 'IN-ML': 'Meghalaya', 'IN-MN': 'Manipur',
    'IN-MP': 'Madhya Pradesh', 'IN-MZ': 'Mizoram', 'IN-NL': 'Nagaland', 'IN-OR': 'Odisha',
    'IN-OD': 'Odisha', 'IN-PB': 'Punjab', 'IN-PY': 'Puducherry', 'IN-RJ': 'Rajasthan',
    'IN-SK': 'Sikkim', 'IN-TG': 'Telangana', 'IN-TS': 'Telangana', 'IN-TN': 'Tamil Nadu',
    'IN-TR': 'Tripura', 'IN-UP': 'Uttar Pradesh', 'IN-UT': 'Uttarakhand', 'IN-UK': 'Uttarakhand',
    'IN-WB': 'West Bengal',
}

AIRPORTS = [
    # Major Indian Metro & Domestic/International Hubs
    {'iata': 'DEL', 'name': 'Indira Gandhi International Airport', 'city': 'New Delhi', 'state': 'Delhi', 'country': 'India', 'lat': 28.5562, 'lon': 77.1000, 'is_india': True, 'aliases': ['delhi', 'ncr', 'gurgaon', 'noida']},
    {'iata': 'BOM', 'name': 'Chhatrapati Shivaji Maharaj International Airport', 'city': 'Mumbai', 'state': 'Maharashtra', 'country': 'India', 'lat': 19.0896, 'lon': 72.8656, 'is_india': True, 'aliases': ['bombay']},
    {'iata': 'BLR', 'name': 'Kempegowda International Airport', 'city': 'Bengaluru', 'state': 'Karnataka', 'country': 'India', 'lat': 13.1986, 'lon': 77.7066, 'is_india': True, 'aliases': ['bangalore']},
    {'iata': 'MAA', 'name': 'Chennai International Airport', 'city': 'Chennai', 'state': 'Tamil Nadu', 'country': 'India', 'lat': 12.9941, 'lon': 80.1709, 'is_india': True, 'aliases': ['madras']},
    {'iata': 'HYD', 'name': 'Rajiv Gandhi International Airport', 'city': 'Hyderabad', 'state': 'Telangana', 'country': 'India', 'lat': 17.2403, 'lon': 78.4294, 'is_india': True, 'aliases': ['secunderabad']},
    {'iata': 'CCU', 'name': 'Netaji Subhas Chandra Bose International Airport', 'city': 'Kolkata', 'state': 'West Bengal', 'country': 'India', 'lat': 22.6547, 'lon': 88.4467, 'is_india': True, 'aliases': ['calcutta']},
    {'iata': 'COK', 'name': 'Cochin International Airport', 'city': 'Kochi', 'state': 'Kerala', 'country': 'India', 'lat': 10.1520, 'lon': 76.4019, 'is_india': True, 'aliases': ['cochin', 'ernakulam', 'munnar']},
    {'iata': 'AMD', 'name': 'Sardar Vallabhbhai Patel International Airport', 'city': 'Ahmedabad', 'state': 'Gujarat', 'country': 'India', 'lat': 23.0772, 'lon': 72.6347, 'is_india': True, 'aliases': ['gandhinagar']},
    {'iata': 'PNQ', 'name': 'Pune International Airport', 'city': 'Pune', 'state': 'Maharashtra', 'country': 'India', 'lat': 18.5821, 'lon': 73.9197, 'is_india': True, 'aliases': ['poona', 'lonavala', 'mahabaleshwar']},
    {'iata': 'GOI', 'name': 'Dabolim Airport (Goa)', 'city': 'Goa (Vasco da Gama)', 'state': 'Goa', 'country': 'India', 'lat': 15.3808, 'lon': 73.8314, 'is_india': True, 'aliases': ['south goa', 'panaji']},
    {'iata': 'GOX', 'name': 'Manohar International Airport (Mopa)', 'city': 'Goa (North Goa)', 'state': 'Goa', 'country': 'India', 'lat': 15.7369, 'lon': 73.8669, 'is_india': True, 'aliases': ['north goa', 'mopa', 'anjuna', 'calangute']},
    {'iata': 'JAI', 'name': 'Jaipur International Airport', 'city': 'Jaipur', 'state': 'Rajasthan', 'country': 'India', 'lat': 26.8242, 'lon': 75.8122, 'is_india': True, 'aliases': ['pink city', 'amer']},
    {'iata': 'LKO', 'name': 'Chaudhary Charan Singh International Airport', 'city': 'Lucknow', 'state': 'Uttar Pradesh', 'country': 'India', 'lat': 26.7606, 'lon': 80.8893, 'is_india': True, 'aliases': []},
    {'iata': 'ATQ', 'name': 'Sri Guru Ram Dass Jee International Airport', 'city': 'Amritsar', 'state': 'Punjab', 'country': 'India', 'lat': 31.7096, 'lon': 74.7973, 'is_india': True, 'aliases': ['golden temple']},
    {'iata': 'IXC', 'name': 'Shaheed Bhagat Singh International Airport', 'city': 'Chandigarh', 'state': 'Chandigarh', 'country': 'India', 'lat': 30.6735, 'lon': 76.7885, 'is_india': True, 'aliases': ['mohali', 'shimla', 'kasauli']},
    {'iata': 'PAT', 'name': 'Jay Prakash Narayan Airport', 'city': 'Patna', 'state': 'Bihar', 'country': 'India', 'lat': 25.5913, 'lon': 85.0880, 'is_india': True, 'aliases': ['nalanda']},
    {'iata': 'BBI', 'name': 'Biju Patnaik International Airport', 'city': 'Bhubaneswar', 'state': 'Odisha', 'country': 'India', 'lat': 20.2444, 'lon': 85.8178, 'is_india': True, 'aliases': ['puri', 'konark']},
    {'iata': 'VNS', 'name': 'Lal Bahadur Shastri International Airport', 'city': 'Varanasi', 'state': 'Uttar Pradesh', 'country': 'India', 'lat': 25.4524, 'lon': 82.8593, 'is_india': True, 'aliases': ['banaras', 'kashi']},
    {'iata': 'GAU', 'name': 'Lokpriya Gopinath Bordoloi International Airport', 'city': 'Guwahati', 'state': 'Assam', 'country': 'India', 'lat': 26.1061, 'lon': 91.5859, 'is_india': True, 'aliases': ['shillong', 'kaziranga']},
    {'iata': 'IXB', 'name': 'Bagdogra International Airport', 'city': 'Siliguri / Bagdogra', 'state': 'West Bengal', 'country': 'India', 'lat': 26.6812, 'lon': 88.3286, 'is_india': True, 'aliases': ['darjeeling', 'gangtok', 'kalimpong', 'sikkim']},
    {'iata': 'SXR', 'name': 'Sheikh ul-Alam International Airport', 'city': 'Srinagar', 'state': 'Jammu and Kashmir', 'country': 'India', 'lat': 33.9871, 'lon': 74.7742, 'is_india': True, 'aliases': ['kashmir', 'gulmarg', 'pahalgam']},
    {'iata': 'IXL', 'name': 'Kushok Bakula Rimpochee Airport', 'city': 'Leh', 'state': 'Ladakh', 'country': 'India', 'lat': 34.1359, 'lon': 77.5465, 'is_india': True, 'aliases': ['ladakh', 'pangong', 'nubra']},
    {'iata': 'TRV', 'name': 'Thiruvananthapuram International Airport', 'city': 'Thiruvananthapuram', 'state': 'Kerala', 'country': 'India', 'lat': 8.4821, 'lon': 76.9201, 'is_india': True, 'aliases': ['trivandrum', 'kovalam', 'varkala']},
    {'iata': 'CCJ', 'name': 'Calicut International Airport', 'city': 'Kozhikode', 'state': 'Kerala', 'country': 'India', 'lat': 11.1368, 'lon': 75.9553, 'is_india': True, 'aliases': ['calicut', 'wayanad']},
    {'iata': 'CNN', 'name': 'Kannur International Airport', 'city': 'Kannur', 'state': 'Kerala', 'country': 'India', 'lat': 11.9186, 'lon': 75.5472, 'is_india': True, 'aliases': ['coorg', 'bekal']},
    {'iata': 'IXE', 'name': 'Mangaluru International Airport', 'city': 'Mangaluru', 'state': 'Karnataka', 'country': 'India', 'lat': 12.9613, 'lon': 74.8901, 'is_india': True, 'aliases': ['mangalore', 'udupi']},
    {'iata': 'CJB', 'name': 'Coimbatore International Airport', 'city': 'Coimbatore', 'state': 'Tamil Nadu', 'country': 'India', 'lat': 11.0300, 'lon': 77.0434, 'is_india': True, 'aliases': ['ooty', 'coonoor', 'valparai']},
    {'iata': 'IXM', 'name': 'Madurai Airport', 'city': 'Madurai', 'state': 'Tamil Nadu', 'country': 'India', 'lat': 9.8345, 'lon': 78.0934, 'is_india': True, 'aliases': ['kodaikanal', 'rameswaram']},
    {'iata': 'TRZ', 'name': 'Tiruchirappalli International Airport', 'city': 'Tiruchirappalli', 'state': 'Tamil Nadu', 'country': 'India', 'lat': 10.7654, 'lon': 78.7097, 'is_india': True, 'aliases': ['trichy', 'thanjavur']},
    {'iata': 'VTZ', 'name': 'Visakhapatnam International Airport', 'city': 'Visakhapatnam', 'state': 'Andhra Pradesh', 'country': 'India', 'lat': 17.7212, 'lon': 83.2245, 'is_india': True, 'aliases': ['vizag', 'araku']},
    {'iata': 'TIR', 'name': 'Tirupati Airport', 'city': 'Tirupati', 'state': 'Andhra Pradesh', 'country': 'India', 'lat': 13.6325, 'lon': 79.5433, 'is_india': True, 'aliases': ['tirumala']},
    {'iata': 'VGA', 'name': 'Vijayawada Airport', 'city': 'Vijayawada', 'state': 'Andhra Pradesh', 'country': 'India', 'lat': 16.5304, 'lon': 80.7968, 'is_india': True, 'aliases': ['amaravati']},
    {'iata': 'RJA', 'name': 'Rajahmundry Airport', 'city': 'Rajahmundry', 'state': 'Andhra Pradesh', 'country': 'India', 'lat': 17.1104, 'lon': 81.8182, 'is_india': True, 'aliases': ['konaseema']},
    {'iata': 'NAG', 'name': 'Dr. Babasaheb Ambedkar International Airport', 'city': 'Nagpur', 'state': 'Maharashtra', 'country': 'India', 'lat': 21.0922, 'lon': 79.0472, 'is_india': True, 'aliases': ['tadoba', 'pench']},
    {'iata': 'IDR', 'name': 'Devi Ahilyabai Holkar Airport', 'city': 'Indore', 'state': 'Madhya Pradesh', 'country': 'India', 'lat': 22.7218, 'lon': 75.8011, 'is_india': True, 'aliases': ['ujjain', 'maheshwar', 'mandu']},
    {'iata': 'BHO', 'name': 'Raja Bhoj Airport', 'city': 'Bhopal', 'state': 'Madhya Pradesh', 'country': 'India', 'lat': 23.2875, 'lon': 77.3374, 'is_india': True, 'aliases': ['sanchi', 'bhimbetka']},
    {'iata': 'JLR', 'name': 'Jabalpur Airport', 'city': 'Jabalpur', 'state': 'Madhya Pradesh', 'country': 'India', 'lat': 23.1778, 'lon': 80.0520, 'is_india': True, 'aliases': ['kanha', 'bandhavgarh', 'bhedaghat']},
    {'iata': 'GWL', 'name': 'Gwalior Airport', 'city': 'Gwalior', 'state': 'Madhya Pradesh', 'country': 'India', 'lat': 26.2933, 'lon': 78.2278, 'is_india': True, 'aliases': ['orchha']},
    {'iata': 'HJR', 'name': 'Khajuraho Airport', 'city': 'Khajuraho', 'state': 'Madhya Pradesh', 'country': 'India', 'lat': 24.8172, 'lon': 79.9186, 'is_india': True, 'aliases': ['panna']},
    {'iata': 'RPR', 'name': 'Swami Vivekananda Airport', 'city': 'Raipur', 'state': 'Chhattisgarh', 'country': 'India', 'lat': 21.1804, 'lon': 81.7388, 'is_india': True, 'aliases': []},
    {'iata': 'IXR', 'name': 'Birsa Munda Airport', 'city': 'Ranchi', 'state': 'Jharkhand', 'country': 'India', 'lat': 23.3143, 'lon': 85.3217, 'is_india': True, 'aliases': ['netarhat']},
    {'iata': 'DGH', 'name': 'Deoghar Airport', 'city': 'Deoghar', 'state': 'Jharkhand', 'country': 'India', 'lat': 24.4451, 'lon': 86.7069, 'is_india': True, 'aliases': []},
    {'iata': 'UDR', 'name': 'Maharana Pratap Airport', 'city': 'Udaipur', 'state': 'Rajasthan', 'country': 'India', 'lat': 24.6177, 'lon': 73.8961, 'is_india': True, 'aliases': ['kumbhalgarh', 'chittorgarh']},
    {'iata': 'JDH', 'name': 'Jodhpur Airport', 'city': 'Jodhpur', 'state': 'Rajasthan', 'country': 'India', 'lat': 26.2511, 'lon': 73.0489, 'is_india': True, 'aliases': ['blue city']},
    {'iata': 'JSA', 'name': 'Jaisalmer Airport', 'city': 'Jaisalmer', 'state': 'Rajasthan', 'country': 'India', 'lat': 26.8886, 'lon': 70.8650, 'is_india': True, 'aliases': ['thar desert']},
    {'iata': 'KQH', 'name': 'Kishangarh Airport', 'city': 'Ajmer / Kishangarh', 'state': 'Rajasthan', 'country': 'India', 'lat': 26.5906, 'lon': 74.8122, 'is_india': True, 'aliases': ['pushkar', 'ajmer']},
    {'iata': 'BKB', 'name': 'Nal Airport (Bikaner)', 'city': 'Bikaner', 'state': 'Rajasthan', 'country': 'India', 'lat': 28.0706, 'lon': 73.2072, 'is_india': True, 'aliases': []},
    {'iata': 'DED', 'name': 'Jolly Grant Airport', 'city': 'Dehradun', 'state': 'Uttarakhand', 'country': 'India', 'lat': 30.1897, 'lon': 78.1803, 'is_india': True, 'aliases': ['rishikesh', 'mussoorie', 'haridwar']},
    {'iata': 'PGH', 'name': 'Pantnagar Airport', 'city': 'Pantnagar / Nainital', 'state': 'Uttarakhand', 'country': 'India', 'lat': 29.0334, 'lon': 79.4737, 'is_india': True, 'aliases': ['nainital', 'corbett', 'almora']},
    {'iata': 'SLV', 'name': 'Shimla Airport (Jubbarhatti)', 'city': 'Shimla', 'state': 'Himachal Pradesh', 'country': 'India', 'lat': 31.0818, 'lon': 77.0680, 'is_india': True, 'aliases': ['simla']},
    {'iata': 'KUU', 'name': 'Kullu-Manali Airport (Bhuntar)', 'city': 'Kullu / Manali', 'state': 'Himachal Pradesh', 'country': 'India', 'lat': 31.8767, 'lon': 77.1544, 'is_india': True, 'aliases': ['manali', 'kasol', 'spiti']},
    {'iata': 'DHM', 'name': 'Kangra Airport (Gaggal)', 'city': 'Dharamshala / Kangra', 'state': 'Himachal Pradesh', 'country': 'India', 'lat': 32.1651, 'lon': 76.2634, 'is_india': True, 'aliases': ['mcleod ganj', 'dalhousie', 'bir']},
    {'iata': 'IXJ', 'name': 'Jammu Civil Enclave Airport', 'city': 'Jammu', 'state': 'Jammu and Kashmir', 'country': 'India', 'lat': 32.6891, 'lon': 74.8374, 'is_india': True, 'aliases': ['katra', 'vaishno devi']},
    {'iata': 'IXZ', 'name': 'Veer Savarkar International Airport', 'city': 'Port Blair', 'state': 'Andaman and Nicobar Islands', 'country': 'India', 'lat': 11.6412, 'lon': 92.7297, 'is_india': True, 'aliases': ['andaman', 'havelock', 'sri vijaya puram']},
    {'iata': 'AGX', 'name': 'Agatti Airport', 'city': 'Agatti Island', 'state': 'Lakshadweep', 'country': 'India', 'lat': 10.8237, 'lon': 72.1760, 'is_india': True, 'aliases': ['lakshadweep', 'bangaram']},
    {'iata': 'DIU', 'name': 'Diu Airport', 'city': 'Diu', 'state': 'Dadra and Nagar Haveli and Daman and Diu', 'country': 'India', 'lat': 20.7131, 'lon': 70.9211, 'is_india': True, 'aliases': ['somnath', 'gir']},
    {'iata': 'BDQ', 'name': 'Vadodara Airport', 'city': 'Vadodara', 'state': 'Gujarat', 'country': 'India', 'lat': 22.3362, 'lon': 73.2263, 'is_india': True, 'aliases': ['baroda', 'kevadia', 'statue of unity']},
    {'iata': 'STV', 'name': 'Surat International Airport', 'city': 'Surat', 'state': 'Gujarat', 'country': 'India', 'lat': 21.1141, 'lon': 72.7418, 'is_india': True, 'aliases': ['saputara', 'daman']},
    {'iata': 'BHJ', 'name': 'Bhuj Airport', 'city': 'Bhuj', 'state': 'Gujarat', 'country': 'India', 'lat': 23.2878, 'lon': 69.6702, 'is_india': True, 'aliases': ['kutch', 'rann']},
    {'iata': 'HSR', 'name': 'Rajkot International Airport (Hirasar)', 'city': 'Rajkot', 'state': 'Gujarat', 'country': 'India', 'lat': 22.3822, 'lon': 71.0369, 'is_india': True, 'aliases': ['rajkot']},
    {'iata': 'JGA', 'name': 'Jamnagar Airport', 'city': 'Jamnagar', 'state': 'Gujarat', 'country': 'India', 'lat': 22.4655, 'lon': 70.0126, 'is_india': True, 'aliases': ['dwarka']},
    {'iata': 'AYJ', 'name': 'Maharishi Valmiki International Airport', 'city': 'Ayodhya', 'state': 'Uttar Pradesh', 'country': 'India', 'lat': 26.7483, 'lon': 82.1508, 'is_india': True, 'aliases': []},
    {'iata': 'IXD', 'name': 'Prayagraj Airport', 'city': 'Prayagraj', 'state': 'Uttar Pradesh', 'country': 'India', 'lat': 25.4401, 'lon': 81.7339, 'is_india': True, 'aliases': ['allahabad']},
    {'iata': 'AGR', 'name': 'Agra Airport', 'city': 'Agra', 'state': 'Uttar Pradesh', 'country': 'India', 'lat': 27.1558, 'lon': 77.9609, 'is_india': True, 'aliases': ['taj mahal']},
    {'iata': 'GOP', 'name': 'Gorakhpur Airport', 'city': 'Gorakhpur', 'state': 'Uttar Pradesh', 'country': 'India', 'lat': 26.7397, 'lon': 83.4497, 'is_india': True, 'aliases': ['kushinagar']},
    {'iata': 'GAY', 'name': 'Gaya Airport', 'city': 'Gaya / Bodh Gaya', 'state': 'Bihar', 'country': 'India', 'lat': 24.7443, 'lon': 84.9512, 'is_india': True, 'aliases': ['bodh gaya']},
    {'iata': 'DBR', 'name': 'Darbhanga Airport', 'city': 'Darbhanga', 'state': 'Bihar', 'country': 'India', 'lat': 26.1928, 'lon': 85.9182, 'is_india': True, 'aliases': ['madhubani']},
    {'iata': 'IXU', 'name': 'Aurangabad Airport', 'city': 'Chhatrapati Sambhajinagar', 'state': 'Maharashtra', 'country': 'India', 'lat': 19.8627, 'lon': 75.3981, 'is_india': True, 'aliases': ['aurangabad', 'ajanta', 'ellora']},
    {'iata': 'SAG', 'name': 'Shirdi Airport', 'city': 'Shirdi', 'state': 'Maharashtra', 'country': 'India', 'lat': 19.6886, 'lon': 74.3789, 'is_india': True, 'aliases': []},
    {'iata': 'SDW', 'name': 'Sindhudurg Airport (Chipi)', 'city': 'Sindhudurg / Tarkarli', 'state': 'Maharashtra', 'country': 'India', 'lat': 16.0005, 'lon': 73.5322, 'is_india': True, 'aliases': ['tarkarli', 'malvan']},
    {'iata': 'HBX', 'name': 'Hubballi Airport', 'city': 'Hubballi', 'state': 'Karnataka', 'country': 'India', 'lat': 15.3617, 'lon': 75.0849, 'is_india': True, 'aliases': ['dandeli', 'badami', 'hampi']},
    {'iata': 'MYQ', 'name': 'Mysuru Airport', 'city': 'Mysuru', 'state': 'Karnataka', 'country': 'India', 'lat': 12.2300, 'lon': 76.6500, 'is_india': True, 'aliases': ['mysore', 'bandipur', 'kabini']},
    {'iata': 'PNY', 'name': 'Puducherry Airport', 'city': 'Puducherry', 'state': 'Puducherry', 'country': 'India', 'lat': 11.9689, 'lon': 79.8101, 'is_india': True, 'aliases': ['pondicherry', 'auroville']},
    {'iata': 'DIB', 'name': 'Dibrugarh Airport', 'city': 'Dibrugarh', 'state': 'Assam', 'country': 'India', 'lat': 27.4839, 'lon': 95.0169, 'is_india': True, 'aliases': []},
    {'iata': 'JRH', 'name': 'Jorhat Airport', 'city': 'Jorhat', 'state': 'Assam', 'country': 'India', 'lat': 26.7315, 'lon': 94.1755, 'is_india': True, 'aliases': ['majuli', 'kaziranga']},
    {'iata': 'TEZ', 'name': 'Tezpur Airport', 'city': 'Tezpur', 'state': 'Assam', 'country': 'India', 'lat': 26.7091, 'lon': 92.7847, 'is_india': True, 'aliases': ['tawang', 'nameri']},
    {'iata': 'SHL', 'name': 'Shillong Airport (Umroi)', 'city': 'Shillong', 'state': 'Meghalaya', 'country': 'India', 'lat': 25.7036, 'lon': 91.9787, 'is_india': True, 'aliases': ['cherrapunji', 'dawki']},
    {'iata': 'PYG', 'name': 'Pakyong Airport', 'city': 'Gangtok / Pakyong', 'state': 'Sikkim', 'country': 'India', 'lat': 27.2261, 'lon': 88.5877, 'is_india': True, 'aliases': ['sikkim', 'gangtok']},
    {'iata': 'IMF', 'name': 'Bir Tikendrajit International Airport', 'city': 'Imphal', 'state': 'Manipur', 'country': 'India', 'lat': 24.7600, 'lon': 93.8967, 'is_india': True, 'aliases': ['loktak']},
    {'iata': 'AJL', 'name': 'Lengpui Airport', 'city': 'Aizawl', 'state': 'Mizoram', 'country': 'India', 'lat': 23.8406, 'lon': 92.6197, 'is_india': True, 'aliases': []},
    {'iata': 'DMU', 'name': 'Dimapur Airport', 'city': 'Dimapur', 'state': 'Nagaland', 'country': 'India', 'lat': 25.8839, 'lon': 93.7711, 'is_india': True, 'aliases': ['kohima', 'dzukou']},
    {'iata': 'IXA', 'name': 'Maharaja Bir Bikram Airport', 'city': 'Agartala', 'state': 'Tripura', 'country': 'India', 'lat': 23.8870, 'lon': 91.2404, 'is_india': True, 'aliases': []},
    {'iata': 'HGI', 'name': 'Donyi Polo Airport (Hollongi)', 'city': 'Itanagar', 'state': 'Arunachal Pradesh', 'country': 'India', 'lat': 26.9680, 'lon': 93.6620, 'is_india': True, 'aliases': ['ziro']},

    # Major International Hubs Connected to India
    {'iata': 'DXB', 'name': 'Dubai International Airport', 'city': 'Dubai', 'state': 'Dubai', 'country': 'United Arab Emirates', 'lat': 25.2532, 'lon': 55.3657, 'is_india': False, 'aliases': ['uae']},
    {'iata': 'AUH', 'name': 'Zayed International Airport', 'city': 'Abu Dhabi', 'state': 'Abu Dhabi', 'country': 'United Arab Emirates', 'lat': 24.4330, 'lon': 54.6511, 'is_india': False, 'aliases': ['uae']},
    {'iata': 'DOH', 'name': 'Hamad International Airport', 'city': 'Doha', 'state': 'Doha', 'country': 'Qatar', 'lat': 25.2731, 'lon': 51.6081, 'is_india': False, 'aliases': []},
    {'iata': 'SIN', 'name': 'Singapore Changi Airport', 'city': 'Singapore', 'state': 'Singapore', 'country': 'Singapore', 'lat': 1.3644, 'lon': 103.9915, 'is_india': False, 'aliases': ['changi']},
    {'iata': 'BKK', 'name': 'Suvarnabhumi Airport', 'city': 'Bangkok', 'state': 'Bangkok', 'country': 'Thailand', 'lat': 13.6900, 'lon': 100.7501, 'is_india': False, 'aliases': []},
    {'iata': 'HKT', 'name': 'Phuket International Airport', 'city': 'Phuket', 'state': 'Phuket', 'country': 'Thailand', 'lat': 8.1132, 'lon': 98.3169, 'is_india': False, 'aliases': []},
    {'iata': 'KUL', 'name': 'Kuala Lumpur International Airport', 'city': 'Kuala Lumpur', 'state': 'Selangor', 'country': 'Malaysia', 'lat': 2.7456, 'lon': 101.7099, 'is_india': False, 'aliases': []},
    {'iata': 'DPS', 'name': 'Ngurah Rai International Airport', 'city': 'Bali (Denpasar)', 'state': 'Bali', 'country': 'Indonesia', 'lat': -8.7482, 'lon': 115.1672, 'is_india': False, 'aliases': ['bali']},
    {'iata': 'MLE', 'name': 'Velana International Airport', 'city': 'Malé', 'state': 'Kaafu', 'country': 'Maldives', 'lat': 4.1918, 'lon': 73.5291, 'is_india': False, 'aliases': ['maldives']},
    {'iata': 'CMB', 'name': 'Bandaranaike International Airport', 'city': 'Colombo', 'state': 'Western', 'country': 'Sri Lanka', 'lat': 7.1808, 'lon': 79.8841, 'is_india': False, 'aliases': ['sri lanka']},
    {'iata': 'KTM', 'name': 'Tribhuvan International Airport', 'city': 'Kathmandu', 'state': 'Bagmati', 'country': 'Nepal', 'lat': 27.6966, 'lon': 85.3591, 'is_india': False, 'aliases': ['nepal']},
    {'iata': 'MCT', 'name': 'Muscat International Airport', 'city': 'Muscat', 'state': 'Muscat', 'country': 'Oman', 'lat': 23.5933, 'lon': 58.2844, 'is_india': False, 'aliases': []},
    {'iata': 'RUH', 'name': 'King Khalid International Airport', 'city': 'Riyadh', 'state': 'Riyadh', 'country': 'Saudi Arabia', 'lat': 24.9576, 'lon': 46.6988, 'is_india': False, 'aliases': []},
    {'iata': 'JED', 'name': 'King Abdulaziz International Airport', 'city': 'Jeddah', 'state': 'Makkah', 'country': 'Saudi Arabia', 'lat': 21.6796, 'lon': 39.1565, 'is_india': False, 'aliases': []},
    {'iata': 'LHR', 'name': 'London Heathrow Airport', 'city': 'London', 'state': 'England', 'country': 'United Kingdom', 'lat': 51.4700, 'lon': -0.4543, 'is_india': False, 'aliases': ['uk']},
    {'iata': 'CDG', 'name': 'Paris Charles de Gaulle Airport', 'city': 'Paris', 'state': 'Île-de-France', 'country': 'France', 'lat': 49.0097, 'lon': 2.5479, 'is_india': False, 'aliases': []},
    {'iata': 'FRA', 'name': 'Frankfurt Airport', 'city': 'Frankfurt', 'state': 'Hesse', 'country': 'Germany', 'lat': 50.0379, 'lon': 8.5622, 'is_india': False, 'aliases': []},
    {'iata': 'AMS', 'name': 'Amsterdam Airport Schiphol', 'city': 'Amsterdam', 'state': 'North Holland', 'country': 'Netherlands', 'lat': 52.3105, 'lon': 4.7683, 'is_india': False, 'aliases': []},
    {'iata': 'ZRH', 'name': 'Zurich Airport', 'city': 'Zurich', 'state': 'Zurich', 'country': 'Switzerland', 'lat': 47.4647, 'lon': 8.5492, 'is_india': False, 'aliases': ['swiss alps']},
    {'iata': 'FCO', 'name': 'Leonardo da Vinci–Fiumicino Airport', 'city': 'Rome', 'state': 'Lazio', 'country': 'Italy', 'lat': 41.8003, 'lon': 12.2389, 'is_india': False, 'aliases': []},
    {'iata': 'IST', 'name': 'Istanbul Airport', 'city': 'Istanbul', 'state': 'Marmara', 'country': 'Türkiye', 'lat': 41.2753, 'lon': 28.7519, 'is_india': False, 'aliases': []},
    {'iata': 'JFK', 'name': 'John F. Kennedy International Airport', 'city': 'New York', 'state': 'New York', 'country': 'United States', 'lat': 40.6413, 'lon': -73.7781, 'is_india': False, 'aliases': ['nyc']},
    {'iata': 'SFO', 'name': 'San Francisco International Airport', 'city': 'San Francisco', 'state': 'California', 'country': 'United States', 'lat': 37.6213, 'lon': -122.3790, 'is_india': False, 'aliases': []},
    {'iata': 'YYZ', 'name': 'Toronto Pearson International Airport', 'city': 'Toronto', 'state': 'Ontario', 'country': 'Canada', 'lat': 43.6777, 'lon': -79.6248, 'is_india': False, 'aliases': []},
    {'iata': 'HND', 'name': 'Tokyo Haneda Airport', 'city': 'Tokyo', 'state': 'Kanto', 'country': 'Japan', 'lat': 35.5494, 'lon': 139.7798, 'is_india': False, 'aliases': []},
    {'iata': 'NRT', 'name': 'Narita International Airport', 'city': 'Tokyo', 'state': 'Chiba', 'country': 'Japan', 'lat': 35.7720, 'lon': 140.3929, 'is_india': False, 'aliases': []},
    {'iata': 'SYD', 'name': 'Sydney Kingsford Smith Airport', 'city': 'Sydney', 'state': 'NSW', 'country': 'Australia', 'lat': -33.9399, 'lon': 151.1753, 'is_india': False, 'aliases': []},
]

AIRLINE_OFFICIAL_URLS = {
    '6E': ('IndiGo', 'https://www.goindigo.in/'),
    'AI': ('Air India', 'https://www.airindia.com/'),
    'IX': ('Air India Express', 'https://www.airindiaexpress.com/'),
    'QP': ('Akasa Air', 'https://www.akasaair.com/'),
    'SG': ('SpiceJet', 'https://www.spicejet.com/'),
    'UK': ('Vistara / Air India', 'https://www.airindia.com/'),
    '9I': ('Alliance Air', 'https://www.allianceair.in/'),
    'S5': ('Star Air', 'https://www.starair.in/'),
    'EK': ('Emirates', 'https://www.emirates.com/'),
    'EY': ('Etihad Airways', 'https://www.etihad.com/'),
    'QR': ('Qatar Airways', 'https://www.qatarairways.com/'),
    'SQ': ('Singapore Airlines', 'https://www.singaporeair.com/'),
    'TG': ('Thai Airways', 'https://www.thaiairways.com/'),
    'MH': ('Malaysia Airlines', 'https://www.malaysiaairlines.com/'),
    'BA': ('British Airways', 'https://www.britishairways.com/'),
    'LH': ('Lufthansa', 'https://www.lufthansa.com/'),
    'AF': ('Air France', 'https://www.airfrance.com/'),
    'KL': ('KLM', 'https://www.klm.com/'),
    'LX': ('SWISS', 'https://www.swiss.com/'),
    'TK': ('Turkish Airlines', 'https://www.turkishairlines.com/'),
    'ZZ': ('Duffel Test Carrier', 'https://www.google.com/travel/flights'),
}


def _haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(min(1.0, a))), 1)


def get_official_booking_info(carrier_iata, airline_name, origin, destination, departure):
    code = (carrier_iata or '').upper().strip()
    name_lower = (airline_name or '').lower()
    if code in AIRLINE_OFFICIAL_URLS:
        label, url = AIRLINE_OFFICIAL_URLS[code]
        return {'airline_label': label, 'url': url, 'is_official_airline': code != 'ZZ'}
    for c, (label, url) in AIRLINE_OFFICIAL_URLS.items():
        if label.lower() in name_lower:
            return {'airline_label': label, 'url': url, 'is_official_airline': True}
    # Authorized meta-search fallback using verified Google Flights search URL
    q = f'Flights from {origin} to {destination} on {departure}'
    return {
        'airline_label': 'Google Flights',
        'url': f'https://www.google.com/travel/flights?q={q.replace(" ", "%20")}',
        'is_official_airline': False,
    }


_OURAIRPORTS_CACHE_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), '..', 'database', 'ourairports_iata.json')
)


def _load_merged_airports():
    by_iata = {a['iata']: {**a, 'source': 'Curated Fallback'} for a in AIRPORTS}
    if os.path.exists(_OURAIRPORTS_CACHE_PATH):
        try:
            with open(_OURAIRPORTS_CACHE_PATH, 'r', encoding='utf-8') as f:
                payload = json.load(f)
            for row in payload.get('airports', []):
                iata = row.get('iata')
                if not iata:
                    continue
                curated = by_iata.get(iata)
                cc = row.get('country_code', '')
                reg = row.get('region', '')
                state_name = (curated or {}).get('state') or IN_REGION_STATES.get(reg) or reg
                country_name = (curated or {}).get('country') or COUNTRY_CODE_NAMES.get(cc, cc)
                by_iata[iata] = {
                    'iata': iata,
                    'name': row.get('name') or (curated or {}).get('name', iata),
                    'city': (curated or {}).get('city') or row.get('city') or iata,
                    'state': state_name,
                    'country': country_name,
                    'lat': row.get('lat', (curated or {}).get('lat', 0.0)),
                    'lon': row.get('lon', (curated or {}).get('lon', 0.0)),
                    'is_india': bool(row.get('is_india', False)),
                    'type': row.get('type', 'medium_airport'),
                    'scheduled': bool(row.get('scheduled', True)),
                    'aliases': (curated or {}).get('aliases', []),
                    'source': 'OurAirports (Public Domain)',
                }
        except Exception:
            pass
    out = list(by_iata.values())
    grid = {}
    for ap in out:
        ap['_public'] = dict(ap)
        ap['_iata_l'] = ap['iata'].lower()
        ap['_city_l'] = (ap['city'] or '').lower()
        ap['_name_l'] = (ap['name'] or '').lower()
        ap['_state_l'] = (ap['state'] or '').lower()
        ap['_country_l'] = (ap['country'] or '').lower()
        ap['_aliases_l'] = [a.lower() for a in ap.get('aliases', [])]
        ap['_blob'] = '\n'.join((
            ap['_iata_l'],
            ap['_city_l'],
            ap['_name_l'],
            ap['_state_l'],
            ap['_country_l'],
            *ap['_aliases_l'],
        ))
        cell = (int(math.floor(ap['lat'] / 4.0)), int(math.floor(ap['lon'] / 4.0)))
        grid.setdefault(cell, []).append(ap)
    return out, grid


MERGED_AIRPORTS, _AIRPORT_GRID = _load_merged_airports()
_SEARCH_CACHE = OrderedDict()
_SEARCH_CACHE_LOCK = Lock()
_SEARCH_CACHE_MAX = 512


def _nearby_candidates(anchor_lat, anchor_lon):
    base_lat = int(math.floor(anchor_lat / 4.0))
    base_lon = int(math.floor(anchor_lon / 4.0))
    buckets = []
    for d_lat in (-1, 0, 1):
        for d_lon in (-1, 0, 1):
            buckets.extend(_AIRPORT_GRID.get((base_lat + d_lat, base_lon + d_lon), ()))
    return buckets


def search_airports(query='', lat=None, lon=None, limit=12):
    raw_q = (query or '').strip()
    cache_key = (
        raw_q.lower(),
        round(lat, 3) if lat is not None else None,
        round(lon, 3) if lon is not None else None,
        limit,
    )
    with _SEARCH_CACHE_LOCK:
        cached = _SEARCH_CACHE.get(cache_key)
        if cached is not None:
            _SEARCH_CACHE.move_to_end(cache_key)
            return {
                'airports': [dict(item) for item in cached['airports']],
                'nearby': [dict(item) for item in cached['nearby']],
                'source': cached['source'],
                'total_catalog': cached['total_catalog'],
            }

    # If a formatted display label like "New Delhi (DEL)" is ever sent, extract code/city cleanly
    paren_code = re.search(r'\(([A-Z]{3})\)\s*$', raw_q)
    if paren_code and len(raw_q) > 6:
        q = paren_code.group(1).lower()
    else:
        q = raw_q.lower()

    terms = expand_query_terms(q) if q else []
    has_coords = lat is not None and lon is not None
    scored = []
    if not terms:
        for ap in MERGED_AIRPORTS:
            score = 100 if ap['is_india'] else 40
            if ap['iata'] in ('DEL', 'BOM', 'BLR', 'MAA', 'HYD', 'CCU', 'COK', 'GOI', 'GOX', 'AMD', 'PNQ', 'JAI'):
                score += 25
            elif ap.get('type') == 'large_airport':
                score += 12
            dist = _haversine_km(lat, lon, ap['lat'], ap['lon']) if has_coords else None
            scored.append((ap, dist, score))
    else:
        for ap in MERGED_AIRPORTS:
            blob = ap['_blob']
            if not any(t in blob for t in terms):
                continue

            iata_l = ap['_iata_l']
            city_l = ap['_city_l']
            name_l = ap['_name_l']
            state_l = ap['_state_l']
            country_l = ap['_country_l']
            aliases = ap['_aliases_l']

            best_score = 0
            for idx_t, t in enumerate(terms):
                # Primary term gets slight boost over expanded equivalents
                bonus = 4 if idx_t == 0 else 0
                s = 0
                if iata_l == t:
                    s = 155
                elif len(t) <= 3 and iata_l.startswith(t):
                    s = 122
                elif city_l == t or any(a == t for a in aliases):
                    s = 115
                elif city_l.startswith(t) or any(a.startswith(t) for a in aliases):
                    s = 105
                elif t in city_l or t in name_l:
                    s = 82
                elif t in state_l or t in country_l or any(t in a for a in aliases):
                    s = 66
                if s > 0:
                    best_score = max(best_score, s + bonus)

            if best_score > 0:
                if ap['is_india']:
                    best_score += 12
                if ap.get('type') == 'large_airport':
                    best_score += 8
                elif ap.get('type') == 'medium_airport':
                    best_score += 4
                dist = _haversine_km(lat, lon, ap['lat'], ap['lon']) if has_coords else None
                scored.append((ap, dist, best_score))

    # Two-pass fuzzy fallback: only scan with SequenceMatcher when zero exact/substring hits exist
    if terms and not scored and len(q) >= 4:
        for ap in MERGED_AIRPORTS:
            fz = fuzzy_token_score(q, [ap['city'], *ap['_aliases_l']], threshold=0.78)
            if fz > 0:
                score = fz + (12 if ap['is_india'] else 0) + (8 if ap.get('type') == 'large_airport' else 4 if ap.get('type') == 'medium_airport' else 0)
                dist = _haversine_km(lat, lon, ap['lat'], ap['lon']) if has_coords else None
                scored.append((ap, dist, score))

    scored.sort(key=lambda x: (-x[2], x[1] if x[1] is not None else 99999, x[0]['city']))
    results = [{**ap['_public'], 'distance_km': dist} for ap, dist, _ in scored[:limit]]

    nearby = []
    anchor = results[0] if results and q else None
    if has_coords:
        anchor_lat, anchor_lon, anchor_iata = lat, lon, None
    elif anchor:
        anchor_lat, anchor_lon, anchor_iata = anchor['lat'], anchor['lon'], anchor['iata']
    else:
        anchor_lat = anchor_lon = anchor_iata = None

    if anchor_lat is not None:
        cands = []
        for ap in _nearby_candidates(anchor_lat, anchor_lon):
            if ap['iata'] == anchor_iata:
                continue
            if abs(ap['lat'] - anchor_lat) > 3.5 or abs(ap['lon'] - anchor_lon) > 4.0:
                continue
            d_km = _haversine_km(anchor_lat, anchor_lon, ap['lat'], ap['lon'])
            if d_km <= 350 and (ap.get('scheduled') or ap.get('type') in ('large_airport', 'medium_airport')):
                cands.append({**ap['_public'], 'distance_km': d_km})
        cands.sort(key=lambda x: (x['distance_km'], 0 if x.get('type') == 'large_airport' else 1))
        nearby = cands[:4]

    payload = {
        'airports': results,
        'nearby': nearby,
        'source': 'OurAirports (Public Domain)',
        'total_catalog': len(MERGED_AIRPORTS),
    }
    with _SEARCH_CACHE_LOCK:
        _SEARCH_CACHE[cache_key] = payload
        _SEARCH_CACHE.move_to_end(cache_key)
        if len(_SEARCH_CACHE) > _SEARCH_CACHE_MAX:
            _SEARCH_CACHE.popitem(last=False)
    return {
        'airports': [dict(item) for item in results],
        'nearby': [dict(item) for item in nearby],
        'source': payload['source'],
        'total_catalog': payload['total_catalog'],
    }
