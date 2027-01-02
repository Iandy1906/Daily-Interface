import re
exec(open('names.py').read())
H={}
for l in open('heads.txt'):
    p=l.split('|'); H[p[-1].strip()]=p[2].split(': ',1)[1].strip()
bone=c['bone organ']; mus=c['muscle organ']|c['head of muscle organ']|c['zone of muscle organ']
skip=re.compile('larynx|pharyn|aryten|thyro|vocal|crico|uvul|palat|oblique head of|rectus capitis|(lateral|medial|superior|inferior) rectus|inferior oblique|superior oblique|levator palp|ventricle|papillary|genio|hyogl|stylo',re.I)
out=[]
for f,n in H.items():
    k=None
    if n=='Skin': k='skin'
    elif re.search('trapezius|sclera',n): k='m'
    elif f in mus and not skip.search(n): k='m'
    elif f in bone or re.search('linea alba|iliotibial|tendon|retinac|patellar lig|costal cartil|tooth|incisor|molar|canine|galea|nasal cart|patella|sternum|manubrium|xiphoid|auric|calcaneal|plantar apon|palmar apon',n,re.I): k='b'
    if k: out.append((k,f,n))
open('use.txt','w').write('\n'.join('%s\t%s\t%s'%x for x in sorted(out)))
import collections; print(collections.Counter(x[0] for x in out))
print([x[2] for x in out if x[0]=='b' and not x[2].startswith('Left')][:400])
print([x[2] for x in out if x[0]=='m' and x[1] not in c['muscle organ'] and not x[2].startswith('Left')])
