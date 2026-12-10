"""Run without Flask or credentials: python test_provider_offline.py from backend."""
import unittest
from unittest.mock import patch
from datetime import date,timedelta
from services import travel_providers as p
from services.weather_service import get_live_weather
from ai.recommender import RecommendationEngine
class OfflineChecks(unittest.TestCase):
    def test_missing_weather_key(self):
        with patch.dict('os.environ',{'OPENWEATHER_API_KEY':''}):
            result=get_live_weather('Munnar')
            self.assertEqual(result['status'],'unavailable');self.assertIsNone(result['temp_c'])
    def test_weather_mapping(self):
        with patch.dict('os.environ',{'OPENWEATHER_API_KEY':'fixture'}), patch('services.weather_service.fetch',return_value={'main':{'temp':24.2,'humidity':61},'weather':[{'main':'Clear','description':'clear sky','icon':'01d'}],'wind':{'speed':2},'timezone':19800}):
            r=get_live_weather('Munnar');self.assertEqual(r['temp_c'],24);self.assertEqual(r['timezone_offset'],19800)
    def test_place_mapping(self):
        with patch.dict('os.environ',{'GOOGLE_MAPS_API_KEY':'fixture'}),patch.object(p,'fetch',return_value={'places':[{'id':'fixture','displayName':{'text':'Test place'},'location':{'latitude':1,'longitude':2}}]}):
            r=p.places('Test');self.assertEqual(r['places'][0]['lat'],1);self.assertIsNone(r['places'][0]['rating'])
    def test_test_flight_never_labelled_live(self):
        with patch.dict('os.environ',{'DUFFEL_ACCESS_TOKEN':'duffel_test_fixture'}),patch.object(p,'fetch',return_value={'data':{'live_mode':True,'offers':[]}}):
            r=p.flights('MAA','DXB',(date.today()+timedelta(days=1)).isoformat(),None,1);self.assertEqual(r['status'],'test')
    def test_invalid_flight(self):
        with patch.dict('os.environ',{'DUFFEL_ACCESS_TOKEN':'duffel_test_fixture'}):
            with self.assertRaises(p.ProviderError):p.flights('MAA','MAA','2027-01-01',None,1)
    def test_score_bounds_and_domestic(self):
        rows=[{'name':'Goa','country':'India','travel_type':['Beach'],'climate':'Tropical'},{'name':'Bali','country':'Indonesia','travel_type':['Beach'],'climate':'Tropical'},{'name':'Jaipur','country':'India','travel_type':['Cultural'],'climate':'Desert'}]
        r=RecommendationEngine().generate_recommendations({'scope':'india_first','interests':['Beach'],'climate':'Tropical'},rows)
        self.assertEqual([x['country'] for x in r],['India','India','Indonesia']);self.assertLess(r[1]['match_score'],60);self.assertTrue(all(0<=x['match_score']<=100 for x in r))
    def test_structured_plan_validation_and_fallback(self):
        fenced='```json\n{"response_type":"travel_plan","destination":"Munnar, India","summary_markdown":"Scenic tea hills.","budget":{"currency":"INR","total_estimated":20000,"categories":[{"name":"Stay","amount":12000,"percentage":60}]},"itinerary":[{"day":1,"title":"Tea Trails","activities":[{"period":"Morning","title":"Eravikulam Park","note":"Book early"}]}]}\n```'
        parsed=p.validate_structured_travel_plan(fenced)
        self.assertIsNotNone(parsed)
        self.assertEqual(parsed['destination'],'Munnar, India')
        self.assertEqual(parsed['budget']['total_estimated'],20000)
        md=p.structured_plan_to_markdown(parsed)
        self.assertIn('### Munnar, India',md)
        self.assertIn('Eravikulam Park',md)
        self.assertIsNone(p.validate_structured_travel_plan('### Plain Markdown Reply\n- Item 1\n- Item 2'))
if __name__=='__main__':unittest.main()
