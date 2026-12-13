"""Offline resource and stability gates. Measurements supplied by trusted host operator.
No background jobs, live traffic duplication, process manipulation or deployment.
"""
import math

def resource_gate(sample, *, job_running=False):
    """Conservative initial policy; actual limits must be enforced by container/OS."""
    required={"cpuPercent","availableRamMiB","freeDiskMiB","websiteHealthy","backupHealthy"}
    if not isinstance(sample,dict) or not required<=set(sample):
        raise ValueError("Missing resource measurements")
    for key in ("cpuPercent","availableRamMiB","freeDiskMiB"):
        v=sample[key]
        if type(v) not in (int,float) or not math.isfinite(v) or v<0:
            raise ValueError("Invalid resource measurement")
    if sample["cpuPercent"]>100:
        raise ValueError("CPU utilization must be normalized to 0–100")
    reasons=[]
    if sample["cpuPercent"]>=70: reasons.append("host CPU busy")
    if sample["availableRamMiB"]<6144: reasons.append("insufficient RAM headroom")
    if sample["freeDiskMiB"]<10240: reasons.append("insufficient disk headroom")
    if sample["websiteHealthy"] is not True: reasons.append("website health unverified")
    if sample["backupHealthy"] is not True: reasons.append("backup health unverified")
    if job_running: reasons.append("another job active")
    return {"allowNewJob":not reasons,"reasons":reasons,"proposedCpuCores":2,
            "proposedMemoryMiB":4096,"enforced":False}

def stability_gate(samples):
    """Assess trusted isolated archival replay telemetry, not live surveillance.
    Require regular observations over at least 48 hours with bounded RSS growth.
    No assertion that lack of observed growth proves absence of leaks.
    """
    if not isinstance(samples,list) or not 2<=len(samples)<=10000:
        raise ValueError("Invalid stability samples")
    prior=None
    for s in samples:
        for k in ("time","rssMiB","latencyMs"):
            v=s.get(k)
            if type(v) not in (int,float) or not math.isfinite(v) or v<0:
                raise ValueError("Invalid telemetry")
        if prior is not None and s["time"]<=prior:
            raise ValueError("Telemetry timestamps must increase")
        prior=s["time"]
    duration=samples[-1]["time"]-samples[0]["time"]
    max_gap=max(b["time"]-a["time"] for a,b in zip(samples,samples[1:]))
    first=samples[0]["rssMiB"]
    peak=max(s["rssMiB"] for s in samples)
    healthy=all(s.get("healthy") is True for s in samples)
    reasons=[]
    if duration<48*3600: reasons.append("48-hour observation incomplete")
    if max_gap>900: reasons.append("telemetry coverage gap")
    if not healthy: reasons.append("observed health failure")
    if peak>4096 or peak-first>256: reasons.append("RSS budget or growth threshold exceeded")
    return {"durationHours":duration/3600,"maxGapSeconds":max_gap,"peakRssMiB":peak,
            "observedPeakGrowthMiB":peak-first,"maxLatencyMs":max(s["latencyMs"] for s in samples),
            "eligibleForOwnerReview":not reasons,"reasons":reasons,"autoDeploy":False,
            "note":"Stability only; accuracy, workload representativeness, rollback and authorization require separate verification."}
