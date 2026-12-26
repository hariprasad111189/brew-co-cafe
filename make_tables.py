"""Build fixed table codes offline. Only rerun if the deployment origin changes."""
from reportlab.graphics.barcode import qrencoder as qr
from pathlib import Path
import base64,json
origin='https://cafe.example.invalid'
codes=[]
for table in range(1,100):
    symbol=qr.QRCode(5,qr.QRErrorCorrectLevel.M)
    symbol.addData(origin+'/#table='+str(table))
    symbol.make()
    bits=''.join('1' if m else '0' for row in symbol.modules for m in row)
    assert len(bits)==37*37
    codes.append(base64.b64encode(int(bits+'0000000',2).to_bytes(172,'big')).decode())
Path('public/tablecodes.js').write_text('const tableOrigin='+json.dumps(origin)+',tableCodes='+json.dumps(codes)+'\n',encoding='utf8')
