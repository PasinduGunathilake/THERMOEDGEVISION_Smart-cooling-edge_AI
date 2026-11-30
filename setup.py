from setuptools import find_packages, setup

setup(
    name="Smart_cooling_edge_AI", #user space between '_' root project name
    version="1.0.0",
    author="Pasindu Gunathilake",
    author_email="pasindugunathilake144@gmail.com",
    description="An edge computer vision system for smart AC energy saving",
    packages=find_packages(),
    install_requires=[
        "flask==3.0.2",
        "flask-cors==4.0.0",
        "opencv-python==4.9.0.80",
        "numpy==1.26.4",
        "onnxruntime-gpu==1.23.2",
        "requests==2.32.0",
        "pyyaml",
        "ipykernel",
        "ultralytics==8.4.115",
        "pymongo==4.17.0",
        "certifi",
        "python-dotenv",
        "werkzeug",
        "GPUtil==1.4.0",
        "psutil"
    ]
)

# pip install -e .