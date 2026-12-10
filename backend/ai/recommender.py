import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import json

class RecommendationEngine:
    def __init__(self):
        self.vectorizer = TfidfVectorizer(stop_words='english')

    def build_feature_string(self, dest):
        """Construct a feature text document for each destination."""
        travel_types = dest.get('travel_type', [])
        if isinstance(travel_types, list):
            travel_types_str = ' '.join(travel_types)
        else:
            travel_types_str = str(travel_types)

        activities = dest.get('activities', [])
        if isinstance(activities, list):
            activities_str = ' '.join(activities)
        else:
            activities_str = str(activities)

        tags = dest.get('tags', [])
        if isinstance(tags, list):
            tags_str = ' '.join(tags)
        else:
            tags_str = str(tags)

        feature_doc = f"{dest.get('name', '')} {dest.get('country', '')} {dest.get('state', '')} {dest.get('budget_category', '')} {dest.get('climate', '')} {travel_types_str} {activities_str} {tags_str} {dest.get('best_season', '')}"
        return feature_doc.lower()

    def generate_recommendations(self, user_preferences, destinations, top_n=10):
        """
        user_preferences dict keys:
        - budget: Budget, Mid-Range, Luxury
        - travel_month: Jan, Feb...
        - num_days: int
        - companion: Solo, Couple, Family, Friends
        - climate: Tropical, Cold, Temperate, Desert, Mediterranean
        - interests: list of strings e.g. ['Adventure', 'Beach', 'Culture', 'Food', 'Photography']
        """
        if not destinations:
            return []

        # Convert destinations list to dicts if needed
        dest_dicts = [d.to_dict() if hasattr(d, 'to_dict') else d for d in destinations]

        # 1. Build document matrix for all destinations
        dest_corpus = [self.build_feature_string(d) for d in dest_dicts]

        # 2. Build user query document from questionnaire answers
        interests_str = ' '.join(user_preferences.get('interests', []))
        user_query = f"{user_preferences.get('budget', '')} {user_preferences.get('climate', '')} {user_preferences.get('companion', '')} {interests_str} {user_preferences.get('travel_month', '')}"
        user_query = user_query.lower()

        try:
            tfidf_matrix = TfidfVectorizer(stop_words="english").fit_transform(dest_corpus + [user_query])
            user_vec = tfidf_matrix[-1]
            dest_matrix = tfidf_matrix[:-1]

            cosine_sims = cosine_similarity(user_vec, dest_matrix).flatten()
        except Exception as e:
            # Fallback scoring if TF-IDF hits edge case
            cosine_sims = np.zeros(len(dest_dicts))

        # Transparent weighted preference match, without an artificial score floor.
        scored_destinations=[]
        for idx,dest in enumerate(dest_dicts):
            criteria=[('Text relevance',float(cosine_sims[idx]),.35)]
            budget=str(user_preferences.get('budget') or '').lower()
            climate=str(user_preferences.get('climate') or '').lower()
            interests={str(i).lower() for i in (user_preferences.get('interests') or [])}
            travel_types={str(i).lower() for i in dest.get('travel_type',[])}
            # Aliases unify the UI's category labels with independently curated tags.
            aliases={'culture':'cultural','mountains':'mountain','foodie':'food'}
            interests={aliases.get(i,i) for i in interests};travel_types={aliases.get(i,i) for i in travel_types}
            matched=interests & travel_types
            if budget:criteria.append(('Budget',float(budget==str(dest.get('budget_category','')).lower()),.20))
            if climate:criteria.append(('Climate',float(climate==str(dest.get('climate','')).lower()),.20))
            if interests:criteria.append(('Interests',len(matched)/len(interests),.25))
            score=round(100*sum(v*w for _,v,w in criteria)/sum(w for _,_,w in criteria))
            copy=dict(dest);copy['match_score']=min(100,max(0,score));copy['match_factors']={n:round(v*100) for n,v,_ in criteria}
            copy['reason']='Matched interests: '+', '.join(sorted(matched)) if matched else 'No exact interest match; ranked using available preference signals.'
            scored_destinations.append(copy)

        # Sort by match_score descending
        scope = user_preferences.get('scope', 'india_first')
        is_indian = lambda x: str(x.get('country', '')).strip().casefold() == 'india'
        if scope == 'india_only':
            scored_destinations = [x for x in scored_destinations if is_indian(x)]
        elif scope == 'international':
            scored_destinations = [x for x in scored_destinations if not is_indian(x)]
        scored_destinations.sort(key=lambda x: (scope == 'india_first' and is_indian(x), x['match_score']), reverse=True)
        return scored_destinations[:top_n]

recommender = RecommendationEngine()
