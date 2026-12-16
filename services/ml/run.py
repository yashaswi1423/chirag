"""
Start the AyuVerify ML service.
Run: python run.py   (from services/ml with venv activated)
"""
import uvicorn

if __name__ == "__main__":
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=False)
