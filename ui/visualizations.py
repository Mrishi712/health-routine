"""
Visualization components for charts and graphs
Uses Plotly for interactive visualizations
"""
import plotly.graph_objects as go
import plotly.express as px
from typing import List, Dict, Any
import pandas as pd


def create_score_chart(history: List[Dict[str, Any]]) -> go.Figure:
    """
    Create a line chart showing score history over time
    
    Args:
        history: List of dicts with 'date' and 'total_score' keys
    
    Returns:
        Plotly figure object
    """
    if not history:
        # Return empty chart with message
        fig = go.Figure()
        fig.add_annotation(
            text="No data available yet. Start tracking!",
            xref="paper", yref="paper",
            x=0.5, y=0.5, showarrow=False,
            font=dict(size=16)
        )
        fig.update_layout(
            title="Score History",
            xaxis_title="Date",
            yaxis_title="Score",
            height=400
        )
        return fig
    
    # Reverse to show oldest to newest
    history = list(reversed(history))
    
    df = pd.DataFrame(history)
    
    fig = go.Figure()
    
    # Add line trace
    fig.add_trace(go.Scatter(
        x=df['date'],
        y=df['total_score'],
        mode='lines+markers',
        name='Daily Score',
        line=dict(color='#2E86AB', width=3),
        marker=dict(size=8),
        hovertemplate='<b>Date:</b> %{x}<br><b>Score:</b> %{y}/100<extra></extra>'
    ))
    
    # Add threshold line at 70 (streak threshold)
    fig.add_hline(
        y=70, 
        line_dash="dash", 
        line_color="green",
        annotation_text="Streak Threshold (70)",
        annotation_position="right"
    )
    
    fig.update_layout(
        title="Your Score History",
        xaxis_title="Date",
        yaxis_title="Score (out of 100)",
        yaxis_range=[0, 105],
        hovermode='x unified',
        height=400,
        template="plotly_white"
    )
    
    return fig


def create_category_chart(breakdown: List[Dict[str, Any]]) -> go.Figure:
    """
    Create a radar/polar chart showing performance by category
    
    Args:
        breakdown: List of dicts with 'category', 'score', 'max_score' keys
    
    Returns:
        Plotly figure object
    """
    if not breakdown:
        fig = go.Figure()
        fig.add_annotation(
            text="No category data available",
            xref="paper", yref="paper",
            x=0.5, y=0.5, showarrow=False,
            font=dict(size=16)
        )
        return fig
    
    # Category display names
    category_names = {
        "steps": "Steps",
        "exercise": "Exercise",
        "learning": "Learning",
        "healthy_meals": "Healthy Meals",
        "calorie_tracking": "Calorie Tracking"
    }
    
    categories = []
    scores = []
    percentages = []
    
    for item in breakdown:
        cat_name = category_names.get(item['category'], item['category'].title())
        categories.append(cat_name)
        scores.append(item['score'])
        
        # Calculate percentage
        if item['max_score'] > 0:
            pct = (item['score'] / item['max_score']) * 100
        else:
            pct = 0
        percentages.append(pct)
    
    # Close the radar chart
    categories.append(categories[0])
    percentages.append(percentages[0])
    
    fig = go.Figure()
    
    fig.add_trace(go.Scatterpolar(
        r=percentages,
        theta=categories,
        fill='toself',
        name='Performance',
        line=dict(color='#A23B72', width=2),
        fillcolor='rgba(162, 59, 114, 0.3)'
    ))
    
    fig.update_layout(
        polar=dict(
            radialaxis=dict(
                visible=True,
                range=[0, 100],
                ticksuffix='%'
            )
        ),
        showlegend=False,
        title="Category Performance",
        height=400
    )
    
    return fig


def create_streak_display(streak_data: Dict[str, int]) -> str:
    """
    Create a formatted display for streak information
    
    Args:
        streak_data: Dict with 'current_streak' and 'longest_streak' keys
    
    Returns:
        HTML string for display
    """
    current = streak_data.get('current_streak', 0)
    longest = streak_data.get('longest_streak', 0)
    
    # Determine emoji based on current streak
    if current >= 30:
        emoji = "🔥🔥🔥"
        message = "Incredible streak!"
    elif current >= 14:
        emoji = "🔥🔥"
        message = "Amazing consistency!"
    elif current >= 7:
        emoji = "🔥"
        message = "Great momentum!"
    elif current >= 3:
        emoji = "⭐"
        message = "Building a habit!"
    elif current > 0:
        emoji = "✨"
        message = "Keep it up!"
    else:
        emoji = "💪"
        message = "Start your streak today!"
    
    html = f"""
    <div style="text-align: center; padding: 20px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); 
                border-radius: 10px; color: white; margin: 10px 0;">
        <h2 style="margin: 0; font-size: 3em;">{emoji}</h2>
        <h3 style="margin: 10px 0;">Current Streak: {current} days</h3>
        <p style="margin: 5px 0; font-size: 1.1em;">{message}</p>
        <p style="margin: 10px 0; opacity: 0.9;">Longest Streak: {longest} days</p>
        <p style="margin: 5px 0; font-size: 0.9em; opacity: 0.8;">
            (Maintain 70+ score to continue your streak)
        </p>
    </div>
    """
    
    return html


def create_statistics_display(stats: Dict[str, Any]) -> str:
    """
    Create a formatted display for user statistics
    
    Args:
        stats: Dict with total_days, avg_score, best_score, worst_score
    
    Returns:
        HTML string for display
    """
    if stats.get('total_days', 0) == 0:
        return """
        <div style="text-align: center; padding: 30px; background: #f0f0f0; 
                    border-radius: 10px; margin: 10px 0;">
            <h3>📊 No Statistics Yet</h3>
            <p>Start tracking your daily metrics to see your progress!</p>
        </div>
        """
    
    total_days = stats['total_days']
    avg_score = stats['avg_score']
    best_score = stats['best_score']
    worst_score = stats['worst_score']
    
    # Determine performance level
    if avg_score >= 80:
        level = "🏆 Elite Performer"
        color = "#FFD700"
    elif avg_score >= 70:
        level = "⭐ High Achiever"
        color = "#4CAF50"
    elif avg_score >= 60:
        level = "📈 Consistent Tracker"
        color = "#2196F3"
    else:
        level = "🌱 Building Habits"
        color = "#9C27B0"
    
    html = f"""
    <div style="background: white; border-radius: 10px; padding: 20px; 
                box-shadow: 0 2px 10px rgba(0,0,0,0.1); margin: 10px 0;">
        <h3 style="margin-top: 0; color: {color};">{level}</h3>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-top: 15px;">
            <div style="text-align: center; padding: 15px; background: #f8f9fa; border-radius: 8px;">
                <div style="font-size: 2em; font-weight: bold; color: #2E86AB;">{total_days}</div>
                <div style="color: #666; margin-top: 5px;">Days Tracked</div>
            </div>
            <div style="text-align: center; padding: 15px; background: #f8f9fa; border-radius: 8px;">
                <div style="font-size: 2em; font-weight: bold; color: #A23B72;">{avg_score:.1f}</div>
                <div style="color: #666; margin-top: 5px;">Average Score</div>
            </div>
            <div style="text-align: center; padding: 15px; background: #f8f9fa; border-radius: 8px;">
                <div style="font-size: 2em; font-weight: bold; color: #4CAF50;">{best_score}</div>
                <div style="color: #666; margin-top: 5px;">Best Score</div>
            </div>
            <div style="text-align: center; padding: 15px; background: #f8f9fa; border-radius: 8px;">
                <div style="font-size: 2em; font-weight: bold; color: #FF6B6B;">{worst_score}</div>
                <div style="color: #666; margin-top: 5px;">Lowest Score</div>
            </div>
        </div>
    </div>
    """
    
    return html

# Made with Bob
