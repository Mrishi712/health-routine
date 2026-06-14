"""
Scoring Engine - Deterministic calculation of daily health scores
Implements the exact scoring algorithm from requirements
"""
from typing import Dict, Any
import health-routine.config


class ScoringEngine:
    """
    Calculates health routine scores based on daily metrics
    All calculations are deterministic and follow strict rules
    """
    
    @staticmethod
    def calculate_steps_score(steps_walked: int, step_goal: int) -> Dict[str, Any]:
        """
        Calculate steps score (Max 25 pts)
        Formula: (steps_walked / step_goal) * 25
        Rule: Round to nearest integer. If steps_walked >= step_goal, score is 25.
        """
        if step_goal <= 0:
            return {"score": 0, "max_score": 25, "details": "Invalid step goal"}
        
        if steps_walked >= step_goal:
            score = 25
        else:
            score = round((steps_walked / step_goal) * 25)
        
        return {
            "score": score,
            "max_score": 25,
            "details": f"{steps_walked}/{step_goal} steps"
        }
    
    @staticmethod
    def calculate_exercise_score(exercise_minutes: int) -> Dict[str, Any]:
        """
        Calculate exercise score (Max 20 pts)
        Rule: If exercise_minutes >= 30, score is 20. Otherwise, score is 0.
        """
        threshold = config.SCORING_RULES["exercise"]["threshold_minutes"]
        score = 20 if exercise_minutes >= threshold else 0
        
        return {
            "score": score,
            "max_score": 20,
            "details": f"{exercise_minutes} minutes (need {threshold}+)"
        }
    
    @staticmethod
    def calculate_learning_score(topic_learned: bool) -> Dict[str, Any]:
        """
        Calculate learning score (Max 20 pts)
        Rule: If topic_learned is true, score is 20. Otherwise, score is 0.
        """
        score = 20 if topic_learned else 0
        
        return {
            "score": score,
            "max_score": 20,
            "details": "Yes" if topic_learned else "No"
        }
    
    @staticmethod
    def calculate_healthy_meals_score(healthy_meals_count: int) -> Dict[str, Any]:
        """
        Calculate healthy meals score (Max 15 pts)
        Formula: healthy_meals_count * 5
        Rule: Cap strictly at 15 points maximum.
        """
        points_per_meal = config.SCORING_RULES["healthy_meals"]["points_per_meal"]
        max_meals = config.SCORING_RULES["healthy_meals"]["max_meals"]
        
        # Ensure count is within valid range
        meals_count = max(0, min(healthy_meals_count, max_meals))
        score = meals_count * points_per_meal
        
        return {
            "score": score,
            "max_score": 15,
            "details": f"{meals_count}/{max_meals} meals"
        }
    
    @staticmethod
    def calculate_calorie_tracking_score(calories_logged: bool, 
                                        calories_within_target: bool) -> Dict[str, Any]:
        """
        Calculate calorie tracking score (Max 20 pts)
        Base Rule: If calories_logged is true, award 10 points.
        Bonus Rule: If calories_logged is true AND calories_within_target is true, 
                   award an additional 10 points. Max is 20.
        """
        score = 0
        status_parts = []
        
        if calories_logged:
            score += 10
            status_parts.append("Logged")
            
            if calories_within_target:
                score += 10
                status_parts.append("Within Target")
            else:
                status_parts.append("Over/Under Target")
        else:
            status_parts.append("Not Logged")
        
        return {
            "score": score,
            "max_score": 20,
            "details": " + ".join(status_parts)
        }
    
    @staticmethod
    def calculate_total_score(user_input: Dict[str, Any]) -> Dict[str, Any]:
        """
        Calculate total score and breakdown for all categories
        
        Args:
            user_input: Dictionary containing:
                - steps_walked: int
                - step_goal: int
                - exercise_minutes: int
                - topic_learned: bool
                - healthy_meals_count: int (0-3)
                - calories_logged: bool
                - calories_within_target: bool
        
        Returns:
            Dictionary with total_score and breakdown by category
        """
        # Calculate individual scores
        steps = ScoringEngine.calculate_steps_score(
            user_input['steps_walked'],
            user_input['step_goal']
        )
        
        exercise = ScoringEngine.calculate_exercise_score(
            user_input['exercise_minutes']
        )
        
        learning = ScoringEngine.calculate_learning_score(
            user_input['topic_learned']
        )
        
        healthy_meals = ScoringEngine.calculate_healthy_meals_score(
            user_input['healthy_meals_count']
        )
        
        calorie_tracking = ScoringEngine.calculate_calorie_tracking_score(
            user_input['calories_logged'],
            user_input['calories_within_target']
        )
        
        # Calculate total
        total_score = (
            steps['score'] +
            exercise['score'] +
            learning['score'] +
            healthy_meals['score'] +
            calorie_tracking['score']
        )
        
        # Build breakdown
        breakdown = {
            "steps": steps,
            "exercise": exercise,
            "learning": learning,
            "healthy_meals": healthy_meals,
            "calorie_tracking": calorie_tracking
        }
        
        return {
            "total_score": total_score,
            "max_total_score": config.MAX_TOTAL_SCORE,
            "breakdown": breakdown,
            "user_input": user_input
        }
    
    @staticmethod
    def validate_user_input(user_input: Dict[str, Any]) -> tuple[bool, str]:
        """
        Validate user input before scoring
        Returns: (is_valid, error_message)
        """
        required_fields = [
            'steps_walked', 'step_goal', 'exercise_minutes',
            'topic_learned', 'healthy_meals_count',
            'calories_logged', 'calories_within_target'
        ]
        
        # Check all required fields present
        for field in required_fields:
            if field not in user_input:
                return False, f"Missing required field: {field}"
        
        # Validate types and ranges
        if not isinstance(user_input['steps_walked'], int) or user_input['steps_walked'] < 0:
            return False, "steps_walked must be a non-negative integer"
        
        if not isinstance(user_input['step_goal'], int) or user_input['step_goal'] <= 0:
            return False, "step_goal must be a positive integer"
        
        if not isinstance(user_input['exercise_minutes'], int) or user_input['exercise_minutes'] < 0:
            return False, "exercise_minutes must be a non-negative integer"
        
        if not isinstance(user_input['topic_learned'], bool):
            return False, "topic_learned must be a boolean"
        
        if not isinstance(user_input['healthy_meals_count'], int):
            return False, "healthy_meals_count must be an integer"
        
        if user_input['healthy_meals_count'] < 0 or user_input['healthy_meals_count'] > 3:
            return False, "healthy_meals_count must be between 0 and 3"
        
        if not isinstance(user_input['calories_logged'], bool):
            return False, "calories_logged must be a boolean"
        
        if not isinstance(user_input['calories_within_target'], bool):
            return False, "calories_within_target must be a boolean"
        
        return True, ""

# Made with Bob
