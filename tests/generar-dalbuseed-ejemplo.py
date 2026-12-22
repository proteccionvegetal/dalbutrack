"""Generate reproducible practice reports from DalbuSeed's actual R script."""
import csv
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile

base = Path(__file__).resolve().parents[1]
stages = ("VE", "V1", "V2", "V3")
node = os.environ.get("NODE", "node")
rscript = os.environ.get("RSCRIPT", "Rscript")
js = """
await import('./dalbuseed/modelo.js');
const {datosEjemplo} = await import('./dalbuseed/ejemplo-datos.mjs');
const d = datosEjemplo(globalThis.Espomero);
console.log(JSON.stringify(Object.fromEntries(['VE','V1','V2','V3'].map(s => [s, d.csv(d.salida.filter(r=>r.estadio===s))]))));
"""
entrada = json.loads(subprocess.check_output([node, "--input-type=module", "-e", js], cwd=base).decode("utf-8"))
with tempfile.TemporaryDirectory(prefix="dalbuseed-simulado-") as tmp:
    tmp = Path(tmp)
    for s in stages:
        (tmp / f"{s}.csv").write_bytes(entrada[s].encode("utf-8"))
    script = """
if (.Platform$OS.type=="windows") Sys.setlocale("LC_CTYPE","English_United States.utf8")
source("dalbuseed/Espomero.R",encoding="UTF-8")
p <- commandArgs(trailingOnly=TRUE)[1]
for(s in c("VE","V1","V2","V3")) analizar_espomero(file.path(p,paste0(s,".csv")),file.path(p,s),usar_calendario=FALSE)
"""
    runner = tmp / "calcular.R"
    runner.write_text(script,encoding="utf-8")
    subprocess.run([rscript, "--vanilla", str(runner), str(tmp)], cwd=base, check=True)
    datos = {}
    for s in stages:
        p = tmp / s
        a = (p / "mortalidad_corregida_abbott.csv").read_text(encoding="utf-8")
        o = (p / "resumen_por_ronda.csv").read_text(encoding="utf-8")
        svg = (p / "mortalidad_corregida_abbott.svg").read_text(encoding="utf-8")
        ab = [[x["Horas"],x["Tratamiento"],x["Mortalidad_corregida_Abbott_pct"]] for x in csv.DictReader(io.StringIO(a),delimiter=";")]
        ob = [[x["Horas"],x["Tratamiento"],x["Mortalidad_observada_pct"]] for x in csv.DictReader(io.StringIO(o),delimiter=";")]
        assert ab and any(x[2] for x in ab) and ob and "<circle" in svg
        datos[s] = dict(abbott=ab,observada=ob,svg=svg,csvAbbott=a,csvObservada=o)
    (base / "dalbuseed" / "ejemplo-resultados.json").write_bytes((json.dumps(datos,ensure_ascii=False,separators=(",",":"))+"\n").encode("utf-8"))
print("OK: cuatro estadios calculados por R")
