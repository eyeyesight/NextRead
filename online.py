"""Streamlit Community Cloud entry point; app.py remains the local entry point."""

import os
import runpy
from pathlib import Path

import streamlit as st
from streamlit.errors import StreamlitSecretNotFoundError

# Accessing secrets makes root-level Community Cloud secrets available as env vars.
try:
    st.secrets.to_dict()
except StreamlitSecretNotFoundError:
    pass

os.environ["NEXTREAD_HOSTED"] = "1"
runpy.run_path(str(Path(__file__).with_name("app.py")), run_name="__main__")
