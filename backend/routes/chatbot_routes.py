from flask import Blueprint, request, jsonify
from routes.live_routes import invoke, text
from services.travel_providers import gemini, photo, ProviderError
from services.weather_service import get_live_weather

chatbot_bp=Blueprint('chatbot',__name__)

@chatbot_bp.route('/chatbot/ask',methods=['GET','POST'])
def chatbot_ask():
    data=request.get_json(silent=True) or {} if request.method=='POST' else request.args
    def run():
        message=text(data.get('message',''),4000)
        history=data.get('history',[])
        if not isinstance(history,list): history=[]
        destination=data.get('destination','')
        travel_brief=data.get('travel_brief')
        context={}
        if isinstance(travel_brief,dict):
            safe_brief={k:str(v).strip()[:160] for k,v in travel_brief.items() if v is not None and str(v).strip()}
            if safe_brief:
                context['travel_brief']=safe_brief
                if not destination and safe_brief.get('destination'):
                    destination=safe_brief['destination']
        weather_data=None
        if isinstance(destination,str) and destination.strip() and len(destination)<=160:
            destination=destination.strip()
            context['destination']=destination
            weather_data=get_live_weather(destination)
            context['weather']=weather_data

        res=gemini(message,history,context)

        structured=res.get('structured')
        resolved_dest=(structured.get('destination') if isinstance(structured,dict) else None) or destination
        photo_data=None
        if isinstance(resolved_dest,str) and resolved_dest.strip():
            resolved_dest=resolved_dest.strip()[:160]
            if not weather_data or resolved_dest.lower()!=(destination or '').lower():
                weather_data=get_live_weather(resolved_dest)
            photo_query=(structured.get('photo_query') if isinstance(structured,dict) else None) or f'{resolved_dest} travel landscape'
            try:
                photo_res=photo(photo_query)
                if photo_res.get('photo'):
                    photo_data={
                        **photo_res['photo'],
                        'source':photo_res.get('source','Unsplash'),
                        'status':photo_res.get('status','live'),
                        'fetched_at':photo_res.get('fetched_at')
                    }
            except ProviderError:
                photo_data=None

        res['live_context']={
            'destination':resolved_dest or None,
            'photo':photo_data,
            'weather':weather_data if weather_data and weather_data.get('status')=='live' else None
        }
        return res
    return invoke(run,auth=True)
