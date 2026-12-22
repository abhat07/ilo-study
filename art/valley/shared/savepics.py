"""Save pictures from the test page: valley.save(canvas, "r1/x.jpg") posts here.   python savepics.py FOLDER   (stop it with ctrl-C; listens on this Mac only)"""
import http.server,os,sys
R=os.path.realpath(sys.argv[1])
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(s):
        p=os.path.normpath(os.path.join(R,s.path.lstrip('/')))
        assert p.startswith(R+'/')
        os.makedirs(os.path.dirname(p),exist_ok=True); open(p,'wb').write(s.rfile.read(int(s.headers['Content-Length']))); s.send_response(204); s.send_header('Access-Control-Allow-Origin','*'); s.end_headers()
    def log_message(s,*a): pass
http.server.ThreadingHTTPServer(('127.0.0.1',5198),H).serve_forever()
