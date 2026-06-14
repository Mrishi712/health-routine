"""
Setup script for Health Routine Tracker
Helps users initialize the application
"""
import os
import sys
from pathlib import Path


def create_env_file():
    """Create .env file from template if it doesn't exist"""
    env_path = Path(".env")
    example_path = Path(".env.example")
    
    if env_path.exists():
        print("✅ .env file already exists")
        return True
    
    if not example_path.exists():
        print("❌ .env.example not found")
        return False
    
    # Copy example to .env
    with open(example_path, 'r') as f:
        content = f.read()
    
    with open(env_path, 'w') as f:
        f.write(content)
    
    print("✅ Created .env file from template")
    print("⚠️  Please edit .env and add your OPENROUTER_API_KEY")
    return True


def check_dependencies():
    """Check if required packages are installed"""
    required = [
        'gradio',
        'langchain',
        'langchain_openai',
        'openai',
        'pandas',
        'plotly',
        'bcrypt',
        'python-dotenv'
    ]
    
    missing = []
    for package in required:
        try:
            __import__(package.replace('-', '_'))
        except ImportError:
            missing.append(package)
    
    if missing:
        print("❌ Missing required packages:")
        for pkg in missing:
            print(f"   - {pkg}")
        print("\nInstall them with:")
        print("   pip install -r requirements.txt")
        return False
    
    print("✅ All required packages are installed")
    return True


def create_data_directory():
    """Create data directory for database"""
    data_dir = Path("data")
    data_dir.mkdir(exist_ok=True)
    print("✅ Data directory created")
    return True


def initialize_database():
    """Initialize the database"""
    try:
        from database.models import init_database
        init_database()
        print("✅ Database initialized")
        return True
    except Exception as e:
        print(f"❌ Failed to initialize database: {e}")
        return False


def main():
    """Run setup"""
    print("=" * 50)
    print("🏃 Health Routine Tracker - Setup")
    print("=" * 50)
    print()
    
    steps = [
        ("Creating .env file", create_env_file),
        ("Checking dependencies", check_dependencies),
        ("Creating data directory", create_data_directory),
        ("Initializing database", initialize_database)
    ]
    
    all_success = True
    for step_name, step_func in steps:
        print(f"\n{step_name}...")
        if not step_func():
            all_success = False
            break
    
    print("\n" + "=" * 50)
    if all_success:
        print("✅ Setup completed successfully!")
        print("\nNext steps:")
        print("1. Edit .env and add your OPENROUTER_API_KEY")
        print("2. Run: python app.py")
        print("3. Open: http://localhost:8502")
    else:
        print("❌ Setup incomplete. Please fix the errors above.")
        sys.exit(1)
    print("=" * 50)


if __name__ == "__main__":
    main()

# Made with Bob
