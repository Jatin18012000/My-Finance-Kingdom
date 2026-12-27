"""Writes the number of the files in public/world into world.js, so every device fetches them again when they have changed."""
import hashlib, os, re
here = os.path.dirname(os.path.abspath(__file__)); pub = os.path.join(here, "..", "public"); h = hashlib.sha1()
for f in sorted(os.listdir(os.path.join(pub, "world"))): h.update(f.encode()); h.update(open(os.path.join(pub, "world", f), "rb").read())
p = os.path.join(pub, "world.js"); s = open(p).read(); n = re.sub(r'MADE = "\?v=\w+"', f'MADE = "?v={h.hexdigest()[:8]}"', s); open(p, "w").write(n); print(h.hexdigest()[:8])
