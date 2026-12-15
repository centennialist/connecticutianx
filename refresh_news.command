#!/bin/bash
cd "$(dirname "$0")" || exit 1
echo "Refreshing ConnecticutianX automated CT News Wire..."
python3 scripts/fetch_ct_news.py
echo ""
echo "Done! You can now refresh connecticutianx.com or push to GitHub."
