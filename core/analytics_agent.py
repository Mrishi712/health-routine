"""
Analytics Agent - LangChain-powered AI insights generator
Uses OpenRouter API with reasoning capabilities
"""
from typing import Dict, Any, Optional
from langchain_openai import ChatOpenAI
from langchain.schema import HumanMessage, AIMessage, SystemMessage
import config


class AnalyticsAgent:
    """
    Core Analytics Agent that generates motivational insights
    Uses LangChain with OpenRouter for AI-powered analysis
    """
    
    def __init__(self):
        """Initialize the LangChain agent with OpenRouter configuration"""
        self.llm = ChatOpenAI(
            model=config.MODEL_NAME,
            openai_api_key=config.OPENROUTER_API_KEY,
            openai_api_base=config.OPENROUTER_BASE_URL,
            model_kwargs={
                "reasoning": {"enabled": True}
            }
        )
        
        self.system_prompt = """You are the Core Analytics Agent for a gamified habit-tracking application. 
Your sole purpose is to analyze a user's daily activity metrics and generate motivational, data-driven insights.

Your will receive a score breakdown showing performance across 6 categories:
1. Steps (max 20 points)
2. Exercise (max 20 points)
3. Learning (max 20 points)
4. Healthy Meals (max 10 points)
5. Calorie Tracking (max 20 points)
6. Screen On Time (max 10 points)

Your task is to provide a brief, 2-3 sentence personalized analysis that:
- Praises their biggest win of the day (highest performing metric)
- Gently highlights the single lowest-performing metric
- Offers one actionable tip to improve tomorrow
- Maintains an encouraging, analytical, and supportive peer-like tone

Be concise, specific, and motivating. Focus on data-driven observations."""
    
    def generate_insights(self, score_data: Dict[str, Any], 
                         user_name: str = "there") -> str:
        """
        Generate AI-powered insights based on score breakdown
        
        Args:
            score_data: Dictionary containing total_score, breakdown, and user_input
            user_name: User's display name for personalization
        
        Returns:
            Motivational insight text
        """
        try:
            # Build the analysis prompt
            breakdown = score_data['breakdown']
            total_score = score_data['total_score']
            max_score = score_data['max_total_score']
            
            # Format breakdown for the agent
            breakdown_text = self._format_breakdown(breakdown)
            
            user_prompt = f"""Analyze this daily performance for {user_name}:

**Total Score: {total_score}/{max_score}**

**Score Breakdown:**
{breakdown_text}

Provide your 2-3 sentence motivational analysis focusing on their biggest win and one area for improvement."""
            
            # Create message chain
            messages = [
                SystemMessage(content=self.system_prompt),
                HumanMessage(content=user_prompt)
            ]
            
            # Get AI response
            response = self.llm.invoke(messages)
            
            return response.content.strip()
            
        except Exception as e:
            # Fallback to rule-based insights if AI fails
            print(f"AI insights generation failed: {e}")
            return self._generate_fallback_insights(score_data, user_name)
    
    def _format_breakdown(self, breakdown: Dict[str, Dict[str, Any]]) -> str:
        """Format score breakdown for the AI prompt"""
        lines = []
        
        category_names = {
            "steps": "Steps",
            "exercise": "Exercise",
            "learning": "Learning",
            "healthy_meals": "Healthy Meals",
            "calorie_tracking": "Calorie Tracking",
            "screen_time": "Screen On Time"
        }
        
        for key, data in breakdown.items():
            name = category_names.get(key, key.title())
            score = data['score']
            max_score = data['max_score']
            details = data['details']
            lines.append(f"- **{name}:** {score}/{max_score} ({details})")
        
        return "\n".join(lines)
    
    def _generate_fallback_insights(self, score_data: Dict[str, Any], 
                                   user_name: str) -> str:
        """
        Generate rule-based insights as fallback when AI is unavailable
        """
        breakdown = score_data['breakdown']
        total_score = score_data['total_score']
        
        # Find best and worst categories
        categories = []
        for key, data in breakdown.items():
            percentage = (data['score'] / data['max_score'] * 100) if data['max_score'] > 0 else 0
            categories.append({
                'name': key.replace('_', ' ').title(),
                'score': data['score'],
                'max_score': data['max_score'],
                'percentage': percentage
            })
        
        categories.sort(key=lambda x: x['percentage'], reverse=True)
        best = categories[0]
        worst = categories[-1]
        
        # Generate insight
        if total_score >= 80:
            praise = f"Outstanding work, {user_name}! "
        elif total_score >= 60:
            praise = f"Great effort, {user_name}! "
        else:
            praise = f"Good start, {user_name}! "
        
        best_text = f"Your {best['name']} performance ({best['score']}/{best['max_score']}) is excellent. "
        
        if worst['percentage'] < 50:
            improve_text = f"Focus on improving your {worst['name']} tomorrow to boost your overall score."
        else:
            improve_text = "Keep up the consistency across all categories!"
        
        return praise + best_text + improve_text
    
    def generate_multi_turn_analysis(self, score_data: Dict[str, Any], 
                                    user_name: str,
                                    follow_up_question: str,
                                    previous_response: str) -> str:
        """
        Generate follow-up analysis using conversation history
        Demonstrates reasoning continuation capability
        
        Args:
            score_data: Score breakdown data
            user_name: User's display name
            follow_up_question: User's follow-up question
            previous_response: Previous AI response
        
        Returns:
            Follow-up insight text
        """
        try:
            breakdown_text = self._format_breakdown(score_data['breakdown'])
            
            messages = [
                SystemMessage(content=self.system_prompt),
                HumanMessage(content=f"""Analyze this daily performance for {user_name}:

**Total Score: {score_data['total_score']}/{score_data['max_total_score']}**

**Score Breakdown:**
{breakdown_text}

Provide your motivational analysis."""),
                AIMessage(content=previous_response),
                HumanMessage(content=follow_up_question)
            ]
            
            response = self.llm.invoke(messages)
            return response.content.strip()
            
        except Exception as e:
            print(f"Follow-up analysis failed: {e}")
            return "I'm having trouble generating a follow-up response. Please try again."

# Made with Bob
