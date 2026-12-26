"""Approximate plan alignment from owner supplied screenshot; NOT a cadastral survey."""
import numpy as np,json
from pathlib import Path
R=Path(__file__).resolve().parent
G=json.loads((R/'geometry.json').read_text())
door=np.array([[[326,415],[405,422],[473,428],[543,435]],[[314,529],[386,536],[461,542],[532,550]],[[317,647],[384,653],[453,661],[535,670]]],float)
X=np.array([[1,c,r] for r in range(3) for c in range(4)])
fit=np.linalg.lstsq(X,door.reshape(-1,2),rcond=None)[0];ppm=12.3
u=fit[1]/np.linalg.norm(fit[1]);v=np.array([-u[1],u[0]])
origin=fit[0]+1.5*fit[1]+2*fit[2]
colstep=round(float(np.linalg.norm(fit[1])/ppm),1);rowstep=round(float(np.linalg.norm(fit[2])/ppm),1)
def xy(px,py):
 d=np.array([px,py])-origin
 return round(float(d@u/ppm),2),round(G['LENGTH']/2+float(d@v/ppm),2)
assert colstep==5.9 and rowstep==9.5
# Keep known interior dimensions, individual spacing and all original IDs.
G['blocks']=[{'block':i+1,'x':round((i-1.5)*colstep,3),'z':-rowstep} for i in range(4)]
G['OTHER_TUNNELS']=[{'x':b['x'],'z':z,'covered':False,'empty':True} for b in G['blocks'] for z in (0,-2*rowstep)]
# Current side plots requested by owner; map snapshot predates the current crop state.
# Keep the previous lateral footprint widths; align the four rows with the new tunnel pitch.
for p in G['CONTEXT_PLOTS']:p['z']=-(p['row']-1)*rowstep-G['LENGTH']/2
def building(px,py,w,d,h,roof,name):
 x,z=xy(px,py);return {'x':x,'z':z,'w':w,'d':d,'h':h,'roof':roof,'name':name}
# Footprints from the two captures; roof/building height remains illustrative. Label uncertainty for ancillary structures.
G['BUILDINGS']=[
 building(155,694,4.7,3.4,2.5,'#ad7961','Anexo menor (huella aproximada)'),
 building(410,860,11.5,6.8,3.5,'#d8c9a7','CEV (edificio frente a los invernaderos)'),
 building(408,1038,8.3,18.4,3.2,'#888a88','Edificio longitudinal contiguo'),
 building(188,885,11.8,9.8,3.0,'#999b97','Edificio lateral'),
 building(166,1080,7.3,20.0,2.8,'#a69b8e','Sector longitudinal lateral (huella aproximada)')
]
G['SITE']={'left':-38,'right':29,'rear':-38,'front':57};G['AREA_SITE']={'left':-38,'right':29,'rear':-38,'front':6.6}
# Keep owner's previous aisle reduction and do not represent a paved road absent from the capture.
G['SITE_PATHS']=[[-10.7,-9.9,-34.0,6.0],[-35,16,4.85,5.33],[-35.0,17.0,-33.25,-32.6],[-4.4,26,13.0,14.4]]
G['AREA_PATHS']=[p for p in G['SITE_PATHS'] if p[2]<G['AREA_SITE']['front']]
G['gps_reference']={'reference':'dos capturas GPS privadas','scale_px_per_m':ppm,'door_fit_residual_max_px':round(float(np.abs(X@fit-door.reshape(-1,2)).max()),2),'door_pitch_col_m_est':colstep,'door_pitch_row_m_est':rowstep,'building_note':'Huella desde satélite, alturas aproximadas no medidas','front_door_midpoint_px':origin.tolist(),'x_basis':u.tolist(),'depth_basis':v.tolist()}
# Visible trees around CEV; crowns approximate from aerial screenshot, illustrative.
G['GPS_TREES']=[(*xy(*p),h,r) for p,h,r in [((475,750),7.0,3.5),((496,842),8.8,4.1),((288,1019),9.3,5.9),((293,1230),8.2,4.0),((590,1150),8.8,4.8),((624,990),7.2,4.2),((600,1290),9.1,4.4),((80,1170),7.4,4.8),((515,1210),9.2,4.0),((700,1050),7.5,4.2),((220,1320),7.0,3.2),((382,1290),8,4.2)]]
# Small orchard at right of greenhouse rows, observed pattern rather than measured individuals.
G['GPS_ORCHARD']=[(round(17.0+i*3.35,2),round(-20+j*3.10,2)) for i in range(4) for j in range(8)]
# Dimensions are approximate, no new observations or cadastral measurements.
(R/'gps-geometry.json').write_text(json.dumps(G,indent=2),encoding='utf-8')
print('Door estimated centre pitch:',colstep,rowstep,'m; scale:',ppm,'px/m; CEV footprint centre',G['BUILDINGS'][1])
