import pandas as pd, numpy as np, json, sys
F=sys.argv[1]
df=pd.read_csv(F,usecols=["DATE","TMAX","TMAX_ATTRIBUTES","TMIN","TMIN_ATTRIBUTES","PRCP"],low_memory=False)
df["DATE"]=pd.to_datetime(df.DATE)
print("range",df.DATE.min(),df.DATE.max(),"rows",len(df),"dupes",df.DATE.duplicated().sum())
# quality flag = 2nd field of attributes
for c in ["TMAX","TMIN"]:
    q=df[c+"_ATTRIBUTES"].fillna("").str.split(",").str[1].fillna("")
    print(c,"qflag counts",q[q!=""].value_counts().to_dict())
    df.loc[q!="",c]=np.nan
    df[c]=(df[c]/10*9/5+32).round(1)
df["year"]=df.DATE.dt.year
cov=df.groupby("year").agg(n=("TMAX","count"),nmin=("TMIN","count"))
days=df.groupby("year").size()
print(cov[cov.n<350])
df=df[(df.year>=1940)&(df.year<=2025)]
# daily file
d=df[["DATE","TMAX","TMIN"]].copy(); d["DATE"]=d.DATE.dt.strftime("%Y-%m-%d")
d.rename(columns={"DATE":"date","TMAX":"tmax","TMIN":"tmin"}).to_csv("data/daily.csv",index=False)
# annual
g=df.groupby("year")
ann=pd.DataFrame({"n":g.TMAX.count(),"tmax":g.TMAX.mean().round(2),"tmin":g.TMIN.mean().round(2),
 "d110":g.TMAX.apply(lambda s:(s.round()>=110).sum()),
 "n90":g.TMIN.apply(lambda s:(s.round()>=90).sum())})
ann["complete"]=(ann.n>=350)
ann.to_csv("data/annual.csv")
c=ann[ann.complete]
print("incomplete years:",list(ann[~ann.complete].index))
for a,b in [(1940,1969),(1980,1989),(2016,2025)]:
    s=c.loc[a:b]; print(a,b,"tmax",s.tmax.mean().round(2),"tmin",s.tmin.mean().round(2),"d110",s.d110.mean().round(1),"n90",s.n90.mean().round(1))
print(c.sort_values("d110").tail(5)[["d110","n90"]])
# first/last 110 day
fl=df[df.TMAX.round()>=110].groupby("year").DATE.agg(["min","max"])
fl["first"]=fl["min"].dt.dayofyear; fl["last"]=fl["max"].dt.dayofyear
x=fl.join(c,how="inner")
for a,b in [(1980,1989),(2016,2025)]:
    s=x.loc[a:b]; print(a,b,"first doy",s["first"].mean().round(1),"last",s["last"].mean().round(1))
