import collections
c=collections.defaultdict(set)
for l in open('isa_element_parts.txt',encoding='utf8').read().split('\n')[1:]:
    p=l.rstrip('\r').split('\t')
    if len(p)==3: c[p[1]].add(p[2])
best={}
for n,f in c.items():
    for x in f:
        if x not in best or (len(c[best[x]]),-len(n))>(len(f),-len(n)): best[x]=n
