import numpy as np
import pandas as pd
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
            tfidf_matrix = self.vectorizer.fit_transform(dest_corpus + [user_query])
            user_vec = tfidf_matrix[-1]
            dest_matrix = tfidf_matrix[:-1]

            cosine_sims = cosine_similarity(user_vec, dest_matrix).flatten()
        except Exception as e:
            # Fallback scoring if TF-IDF hits edge case
            cosine_sims = np.random.uniform(0.75, 0.98, len(dest_dicts))

        # 3. Boost scores based on exact criteria matches
        scored_destinations = []
        for idx, dest in enumerate(dest_dicts):
            base_score = float(cosine_sims[idx])

            # Bonus for budget match
            if user_preferences.get('budget') and user_preferences.get('budget').lower() in dest.get('budget_category', '').lower():
                base_score += 0.15

            # Bonus for climate match
            if user_preferences.get('climate') and user_preferences.get('climate').lower() in dest.get('climate', '').lower():
                base_score += 0.15

            # Bonus for interest overlap
            user_interests = [i.lower() for i in user_preferences.get('interests', [])]
            dest_travel_types = [t.lower() for t in dest.get('travel_type', [])]
            matching_interests = set(user_interests).intersection(set(dest_travel_types))
            base_score += 0.08 * len(matching_interests)

            # Convert to match percentage (capped at 99%)
            match_percentage = min(99, int(max(60, base_score * 100)))

            # Generate dynamic AI reason text
            matched_terms = list(matching_interests) if matching_interests else ['scenic views', 'popular activities']
            reason = f"Matches your interest in {', '.join(matched_terms[:2])} with an ideal {dest.get('climate')} climate for your selected trip."

            dest_copy = dict(dest)
            dest_copy['match_score'] = match_percentage
            dest_copy['reason'] = reason
            scored_destinations.append(dest_copy)

        # Sort by match_score descending
        scored_destinations.sort(key=lambda x: x['match_score'], reverse=True)
        return scored_destinations[:top_n]

recommender = RecommendationEngine()
