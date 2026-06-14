"""
Report Generator - Formats score data into markdown reports
Creates the structured output format required by the specification
"""
from typing import Dict, Any


class ReportGenerator:
    """Generates formatted markdown reports from score data and AI insights"""
    
    @staticmethod
    def generate_daily_report(score_data: Dict[str, Any], 
                             ai_insights: str) -> str:
        """
        Generate a complete daily performance report in markdown format
        
        Args:
            score_data: Dictionary containing total_score, breakdown, and user_input
            ai_insights: AI-generated motivational insights
        
        Returns:
            Formatted markdown report string
        """
        total_score = score_data['total_score']
        max_score = score_data['max_total_score']
        breakdown = score_data['breakdown']
        user_input = score_data['user_input']
        
        # Build the report
        report = f"""---
## Daily Performance Report
**Total Score: {total_score}/{max_score}**

### 📊 Score Breakdown
"""
        
        # Add each category
        report += ReportGenerator._format_steps(breakdown['steps'], user_input)
        report += ReportGenerator._format_exercise(breakdown['exercise'], user_input)
        report += ReportGenerator._format_learning(breakdown['learning'], user_input)
        report += ReportGenerator._format_healthy_meals(breakdown['healthy_meals'], user_input)
        report += ReportGenerator._format_calorie_tracking(breakdown['calorie_tracking'], user_input)
        report += ReportGenerator._format_screen_time(breakdown.get('screen_time', {'score': 0, 'max_score': 10}), user_input)
        
        # Add AI insights
        report += f"""
### 💡 Agent Insights
{ai_insights}
---"""
        
        return report
    
    @staticmethod
    def _format_steps(steps_data: Dict[str, Any], user_input: Dict[str, Any]) -> str:
        """Format steps section"""
        score = steps_data['score']
        max_score = steps_data['max_score']
        steps_walked = user_input['steps_walked']
        step_goal = user_input['step_goal']
        
        return f"* **Steps:** {score}/{max_score} ({steps_walked:,}/{step_goal:,} steps)\n"
    
    @staticmethod
    def _format_exercise(exercise_data: Dict[str, Any], user_input: Dict[str, Any]) -> str:
        """Format exercise section"""
        score = exercise_data['score']
        max_score = exercise_data['max_score']
        minutes = user_input['exercise_minutes']
        
        return f"* **Exercise:** {score}/{max_score} ({minutes} mins)\n"
    
    @staticmethod
    def _format_learning(learning_data: Dict[str, Any], user_input: Dict[str, Any]) -> str:
        """Format learning section"""
        score = learning_data['score']
        max_score = learning_data['max_score']
        learned = "Yes" if user_input['topic_learned'] else "No"
        
        return f"* **Learning:** {score}/{max_score} ({learned})\n"
    
    @staticmethod
    def _format_healthy_meals(meals_data: Dict[str, Any], user_input: Dict[str, Any]) -> str:
        """Format healthy meals section"""
        score = meals_data['score']
        max_score = meals_data['max_score']
        count = user_input['healthy_meals_count']
        
        return f"* **Healthy Meals:** {score}/{max_score} ({count}/2 meals)\n"
    
    @staticmethod
    def _format_calorie_tracking(calorie_data: Dict[str, Any], 
                                 user_input: Dict[str, Any]) -> str:
        """Format calorie tracking section"""
        score = calorie_data['score']
        max_score = calorie_data['max_score']
        
        logged = user_input['calories_logged']
        within_target = user_input['calories_within_target']
        
        if logged and within_target:
            status = "Logged / Within Target"
        elif logged:
            status = "Logged / Over or Under Target"
        else:
            status = "Not Logged"
        
        return f"* **Calorie Tracking:** {score}/{max_score} ({status})\n"

    @staticmethod
    def _format_screen_time(screen_time_data: Dict[str, Any], user_input: Dict[str, Any]) -> str:
        """Format screen time section"""
        score = screen_time_data['score']
        max_score = screen_time_data['max_score']
        minutes = user_input.get('screen_time_minutes', 0)
        
        hours = minutes // 60
        mins = minutes % 60
        time_str = f"{hours}h {mins}m" if hours > 0 else f"{mins}m"
        
        return f"* **Screen On Time:** {score}/{max_score} ({time_str})\n"
    
    @staticmethod
    def generate_summary_stats(stats: Dict[str, Any], streak: Dict[str, int]) -> str:
        """
        Generate a summary statistics report
        
        Args:
            stats: Dictionary with total_days, avg_score, best_score, worst_score
            streak: Dictionary with current_streak and longest_streak
        
        Returns:
            Formatted markdown summary
        """
        if stats['total_days'] == 0:
            return "No data available yet. Start tracking your daily metrics!"
        
        return f"""### 📈 Your Statistics

* **Total Days Tracked:** {stats['total_days']}
* **Average Score:** {stats['avg_score']:.1f}/100
* **Best Score:** {stats['best_score']}/100
* **Current Streak:** {streak['current_streak']} days (70+ score)
* **Longest Streak:** {streak['longest_streak']} days

Keep up the great work! 🎯"""
    
    @staticmethod
    def generate_error_report(error_message: str) -> str:
        """Generate an error report"""
        return f"""---
## ⚠️ Error

{error_message}

Please check your inputs and try again.
---"""

# Made with Bob
