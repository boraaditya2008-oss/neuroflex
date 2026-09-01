import { supabase, isSupabaseConfigured } from '../lib/supabase.ts';

export interface RepAnalysisInput {
  repNumber: number;
  peakAngle: number;
  minAngle: number;
  romRange: number;
  targetMet: boolean;
  compensationFlags?: string[];
  timestamp?: string;
}

export interface MovementAnalysisRequest {
  patientId: string;
  exerciseType: 'knee_extension' | 'shoulder_raise';
  targetAngle?: number;
  startedAt: string;
  endedAt: string;
  reps: RepAnalysisInput[];
  sessionId?: string;
  txnId?: string;
}

export interface MovementAnalysisResult {
  sessionId: string;
  txnId?: string;
  recoveryScore: number; // 0 to 100
  qualityGrade: 'Optimal' | 'Progressing' | 'Guarded' | 'Needs Attention';
  romMetrics: {
    averageRom: number;
    targetRom: number;
    peakRom: number;
    romConsistencyPercentage: number;
    targetAchievementRate: number;
  };
  kinematics: {
    smoothnessScore: number; // 0 to 100
    cadenceConsistency: number; // 0 to 100
    compensationIndex: number; // 0 to 100 (100 is flawless posture)
    detectedCompensations: string[];
  };
  clinicalInsights: {
    headline: string;
    summary: string;
    actionableFeedback: string[];
  };
  repBreakdown: Array<{
    repNumber: number;
    peakAngle: number;
    romRange: number;
    targetMet: boolean;
    symmetryScore: number;
    status: 'Excellent' | 'Good' | 'Partial' | 'Compensated';
  }>;
}

// In-memory fallback stores for demo / offline environment
const memoryPendingPayments = new Map<string, { patientId: string; amount: number; asset: string; status: string; createdAt: string }>();
const memoryUsedTransactions = new Set<string>();

/**
 * Executes multi-factor kinematic movement analysis on repetition telemetry.
 */
export function runMovementAnalysisEngine(params: {
  exerciseType: 'knee_extension' | 'shoulder_raise';
  targetAngle: number;
  reps: RepAnalysisInput[];
  durationSeconds: number;
}): Omit<MovementAnalysisResult, 'sessionId' | 'txnId'> {
  const { exerciseType, targetAngle, reps } = params;
  const totalReps = reps.length;

  if (totalReps === 0) {
    return {
      recoveryScore: 0,
      qualityGrade: 'Needs Attention',
      romMetrics: {
        averageRom: 0,
        targetRom: targetAngle,
        peakRom: 0,
        romConsistencyPercentage: 0,
        targetAchievementRate: 0,
      },
      kinematics: {
        smoothnessScore: 0,
        cadenceConsistency: 0,
        compensationIndex: 100,
        detectedCompensations: [],
      },
      clinicalInsights: {
        headline: 'No Repetitions Logged',
        summary: 'No movement telemetry was captured in this session window.',
        actionableFeedback: ['Ensure your camera has a clear view of your full joint trajectory.'],
      },
      repBreakdown: [],
    };
  }

  // 1. ROM Calculations
  const peakAngles = reps.map((r) => Number(r.peakAngle) || 0);
  const totalPeak = peakAngles.reduce((sum, a) => sum + a, 0);
  const averageRom = Math.round(totalPeak / totalReps);
  const peakRom = Math.max(...peakAngles);
  const targetMetCount = reps.filter((r) => r.targetMet || r.peakAngle >= targetAngle - 5).length;
  const targetAchievementRate = Math.round((targetMetCount / totalReps) * 100);

  // Variance & Consistency
  const variance = peakAngles.reduce((acc, val) => acc + Math.pow(val - averageRom, 2), 0) / totalReps;
  const standardDeviation = Math.sqrt(variance);
  const romConsistencyPercentage = Math.max(20, Math.min(100, Math.round(100 - standardDeviation * 2.5)));

  // 2. Compensatory flags extraction
  const allFlags = new Set<string>();
  let totalCompensations = 0;
  reps.forEach((r) => {
    if (r.compensationFlags && Array.isArray(r.compensationFlags)) {
      r.compensationFlags.forEach((f) => {
        if (!f.toLowerCase().includes('target') && !f.toLowerCase().includes('smooth') && !f.toLowerCase().includes('stable')) {
          allFlags.add(f);
          totalCompensations++;
        }
      });
    }
  });

  const compensationPenalty = Math.min(40, totalCompensations * 6);
  const compensationIndex = Math.max(0, 100 - compensationPenalty);

  // 3. Smoothness & Cadence Score
  const smoothnessScore = Math.max(40, Math.min(98, Math.round(romConsistencyPercentage * 0.8 + (targetAchievementRate > 75 ? 20 : 10))));
  const cadenceConsistency = Math.max(50, Math.min(95, Math.round(100 - standardDeviation * 1.8)));

  // 4. Composite Recovery Score (0 - 100)
  // Weighted: 45% ROM Target, 25% Consistency, 20% Posture/Compensation, 10% Smoothness
  const romScore = Math.min(100, (averageRom / targetAngle) * 100);
  const rawScore = (
    romScore * 0.45 +
    romConsistencyPercentage * 0.25 +
    compensationIndex * 0.20 +
    smoothnessScore * 0.10
  );
  const recoveryScore = Math.max(15, Math.min(100, Math.round(rawScore)));

  // Grade mapping
  let qualityGrade: MovementAnalysisResult['qualityGrade'] = 'Progressing';
  if (recoveryScore >= 88) qualityGrade = 'Optimal';
  else if (recoveryScore >= 72) qualityGrade = 'Progressing';
  else if (recoveryScore >= 55) qualityGrade = 'Guarded';
  else qualityGrade = 'Needs Attention';

  // 5. Clinical Insights
  const exerciseName = exerciseType === 'knee_extension' ? 'Knee Extension' : 'Shoulder Raise';
  const detectedCompensations = Array.from(allFlags);

  let headline = `Substantial Motor Control in ${exerciseName}`;
  if (recoveryScore >= 88) {
    headline = `Exceptional Kinematic Recovery & Full Terminal Extension`;
  } else if (recoveryScore < 60) {
    headline = `Restricted Range of Motion with Mild Postural Compensation`;
  }

  const summary = `Completed ${totalReps} repetitions achieving an average peak joint angle of ${averageRom}° (Prescribed Target: ${targetAngle}°). Movement trajectory demonstrated ${romConsistencyPercentage}% repetition consistency and a ${recoveryScore}/100 composite recovery index.`;

  const actionableFeedback: string[] = [];
  if (averageRom < targetAngle - 8) {
    actionableFeedback.push(`Work on extending an extra ${(targetAngle - averageRom).toFixed(0)}° to reach terminal extension goal.`);
  } else {
    actionableFeedback.push(`Excellent target reach. Sustain a 2-second isometric pause at peak contraction.`);
  }

  if (detectedCompensations.length > 0) {
    actionableFeedback.push(`Mitigate compensatory movement (${detectedCompensations.join(', ')}): keep lumbar spine stabilized against chair.`);
  } else {
    actionableFeedback.push(`Clean biomechanical symmetry with no compensatory torso tilting detected.`);
  }

  // 6. Repetition Breakdown
  const repBreakdown = reps.map((r, idx) => {
    const isMet = r.targetMet || r.peakAngle >= targetAngle - 5;
    let status: 'Excellent' | 'Good' | 'Partial' | 'Compensated' = 'Good';
    if (isMet && r.peakAngle >= targetAngle) status = 'Excellent';
    else if (!isMet && r.peakAngle < targetAngle - 15) status = 'Partial';
    else if (r.compensationFlags && r.compensationFlags.some(f => f.toLowerCase().includes('lean') || f.toLowerCase().includes('shift'))) status = 'Compensated';

    const symmetry = Math.min(100, Math.max(50, Math.round(100 - Math.abs(r.peakAngle - targetAngle) * 1.5)));

    return {
      repNumber: r.repNumber || idx + 1,
      peakAngle: Math.round(r.peakAngle),
      romRange: Math.round(r.romRange || (r.peakAngle - r.minAngle)),
      targetMet: isMet,
      symmetryScore: symmetry,
      status,
    };
  });

  return {
    recoveryScore,
    qualityGrade,
    romMetrics: {
      averageRom,
      targetRom: targetAngle,
      peakRom,
      romConsistencyPercentage,
      targetAchievementRate,
    },
    kinematics: {
      smoothnessScore,
      cadenceConsistency,
      compensationIndex,
      detectedCompensations,
    },
    clinicalInsights: {
      headline,
      summary,
      actionableFeedback,
    },
    repBreakdown,
  };
}

/**
 * Safely retrieve environment variables across Node runtime, Vite bundler, and browser.
 */
function getEnvVar(name: string): string | undefined {
  const gProcess = (globalThis as any).process;
  if (gProcess?.env && gProcess.env[name]) {
    return gProcess.env[name];
  }
  try {
    return (import.meta as any).env?.[name] || (import.meta as any).env?.[`VITE_${name}`];
  } catch (e) {
    return undefined;
  }
}

/**
 * Main HTTP handler for POST /api/rehab/analyze-movement
 */
export async function handleAnalyzeMovementRequest(body: MovementAnalysisRequest): Promise<{
  status: number;
  body: any;
}> {
  const RECEIVE_ADDRESS = getEnvVar('ALGORAND_RECEIVE_ADDRESS') ||
    getEnvVar('VITE_ALGORAND_RECEIVE_ADDRESS') ||
    '4V6Z7K7R53CUPV3Z6NZC7PFFK6Z65LFX347FOG643E2R67Q2F72P34NV4E';
  
  const INDEXER_URL = getEnvVar('ALGORAND_INDEXER_URL') || getEnvVar('VITE_ALGORAND_INDEXER_URL') || 'https://testnet-idx.algonode.cloud';
  const REQUIRED_AMOUNT_ALGO = 0.005;
  const REQUIRED_MICRO_ALGOS = 5000; // 0.005 ALGO in microAlgos
  const rawUsdc = getEnvVar('ALGORAND_USDC_ASSET_ID') || getEnvVar('VITE_ALGORAND_USDC_ASSET_ID');
  const USDC_ASSET_ID = rawUsdc ? Number(rawUsdc) : null;
  const ASSET_NAME = USDC_ASSET_ID ? 'USDC' : 'ALGO';

  const { patientId, exerciseType, reps = [], startedAt, endedAt, sessionId, txnId } = body;
  const targetAngle = body.targetAngle || (exerciseType === 'shoulder_raise' ? 150 : 110);
  const durationSeconds = Math.max(1, Math.round((new Date(endedAt || Date.now()).getTime() - new Date(startedAt || Date.now()).getTime()) / 1000));

  console.log('⚡ [AnalyzeMovement API] Request received:', {
    patientId,
    exerciseType,
    repsCount: reps.length,
    hasSessionId: Boolean(sessionId),
    hasTxnId: Boolean(txnId),
    txnId,
  });

  // ============================================================================
  // PHASE 1: Payment Check — If no valid payment transaction submitted
  // ============================================================================
  if (!txnId || !sessionId) {
    const newSessionId = sessionId || `sess_pay_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    
    // Store pending payment in database or memory
    if (isSupabaseConfigured) {
      try {
        await supabase.from('pending_payments').upsert({
          session_id: newSessionId,
          patient_id: patientId,
          amount: REQUIRED_AMOUNT_ALGO,
          asset: ASSET_NAME,
          status: 'pending',
        });
      } catch (err) {
        console.warn('⚡ [AnalyzeMovement] Supabase pending_payments notice:', err);
      }
    } else {
      memoryPendingPayments.set(newSessionId, {
        patientId,
        amount: REQUIRED_AMOUNT_ALGO,
        asset: ASSET_NAME,
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
    }

    console.log(`🔒 [AnalyzeMovement API] Payment Required (402). Generated sessionId: ${newSessionId}`);

    return {
      status: 402,
      body: {
        error: 'payment_required',
        message: 'Payment of 0.005 Testnet ALGO required to unlock AI movement analysis.',
        amount: String(REQUIRED_AMOUNT_ALGO),
        asset: ASSET_NAME,
        network: 'algorand-testnet',
        payToAddress: RECEIVE_ADDRESS,
        sessionId: newSessionId,
      },
    };
  }

  // ============================================================================
  // PHASE 2: Server-Side Algorand On-Chain Transaction Verification
  // ============================================================================
  console.log(`🔍 [AnalyzeMovement API] Verifying Algorand Testnet Transaction: ${txnId} for sessionId: ${sessionId}`);

  // 1. Anti-Replay / Double-Spend Protection Check
  if (isSupabaseConfigured) {
    try {
      const { data: existingTx } = await supabase
        .from('used_transactions')
        .select('txn_id')
        .eq('txn_id', txnId)
        .maybeSingle();

      if (existingTx) {
        console.warn(`❌ [AnalyzeMovement API] Transaction ID ${txnId} already used!`);
        return {
          status: 402,
          body: {
            error: 'already_used',
            message: 'This Algorand transaction ID has already been verified and consumed for another session.',
            sessionId,
            payToAddress: RECEIVE_ADDRESS,
            amount: String(REQUIRED_AMOUNT_ALGO),
            asset: ASSET_NAME,
          },
        };
      }
    } catch (err) {
      console.warn('Supabase used_transactions lookup warning:', err);
    }
  } else if (memoryUsedTransactions.has(txnId)) {
    console.warn(`❌ [AnalyzeMovement API] Transaction ID ${txnId} already used in memory store!`);
    return {
      status: 402,
      body: {
        error: 'already_used',
        message: 'This Algorand transaction ID has already been used.',
        sessionId,
        payToAddress: RECEIVE_ADDRESS,
        amount: String(REQUIRED_AMOUNT_ALGO),
        asset: ASSET_NAME,
      },
    };
  }

  // 2. Query Algorand Testnet Indexer REST API
  let txnData: any = null;
  try {
    const indexerUrl = `${INDEXER_URL.replace(/\/$/, '')}/v2/transactions/${txnId}`;
    console.log(`⚡ [AnalyzeMovement API] Querying Indexer: ${indexerUrl}`);
    
    const indexerRes = await fetch(indexerUrl);
    if (!indexerRes.ok) {
      if (indexerRes.status === 404) {
        return {
          status: 402,
          body: {
            error: 'not_confirmed',
            message: 'Transaction not yet found on Algorand Indexer. Please wait a few seconds for block finalization and retry.',
            sessionId,
            payToAddress: RECEIVE_ADDRESS,
          },
        };
      }
      throw new Error(`Indexer responded with status: ${indexerRes.status}`);
    }

    const json = (await indexerRes.json()) as any;
    txnData = json.transaction;
  } catch (err: any) {
    console.error('❌ [AnalyzeMovement API] Error querying Algorand Indexer:', err);
    return {
      status: 402,
      body: {
        error: 'indexer_lookup_failed',
        message: 'Unable to reach Algorand Indexer to verify transaction. Please retry in a moment.',
        sessionId,
        payToAddress: RECEIVE_ADDRESS,
      },
    };
  }

  if (!txnData) {
    return {
      status: 402,
      body: {
        error: 'not_confirmed',
        message: 'Transaction data not found. It may still be pending block inclusion.',
        sessionId,
        payToAddress: RECEIVE_ADDRESS,
      },
    };
  }

  // 3. Verification Criteria:
  // a. Confirmed round
  const confirmedRound = txnData['confirmed-round'];
  if (!confirmedRound || confirmedRound <= 0) {
    return {
      status: 402,
      body: {
        error: 'not_confirmed',
        message: 'Transaction is not yet confirmed on Algorand Testnet. Please wait for block confirmation.',
        sessionId,
      },
    };
  }

  // b. Receiver and Amount Verification
  if (USDC_ASSET_ID) {
    // ASA Asset Transfer verification
    const assetTransfer = txnData['asset-transfer-transaction'];
    if (!assetTransfer) {
      return {
        status: 402,
        body: {
          error: 'invalid_transaction_type',
          message: 'Expected an asset transfer transaction for USDC.',
          sessionId,
        },
      };
    }

    if (assetTransfer['asset-id'] !== USDC_ASSET_ID) {
      return {
        status: 402,
        body: {
          error: 'asset_id_mismatch',
          message: `Asset ID ${assetTransfer['asset-id']} does not match required USDC Asset ID ${USDC_ASSET_ID}.`,
          sessionId,
        },
      };
    }

    if (assetTransfer.receiver !== RECEIVE_ADDRESS) {
      return {
        status: 402,
        body: {
          error: 'receiver_mismatch',
          message: `Asset transfer receiver ${assetTransfer.receiver} does not match required address ${RECEIVE_ADDRESS}.`,
          sessionId,
        },
      };
    }
  } else {
    // Native ALGO Payment Verification
    const payment = txnData['payment-transaction'];
    if (!payment) {
      return {
        status: 402,
        body: {
          error: 'invalid_transaction_type',
          message: 'Expected a native ALGO payment transaction.',
          sessionId,
        },
      };
    }

    if (payment.receiver !== RECEIVE_ADDRESS) {
      console.warn(`❌ [AnalyzeMovement API] Receiver mismatch: Expected ${RECEIVE_ADDRESS}, got ${payment.receiver}`);
      return {
        status: 402,
        body: {
          error: 'receiver_mismatch',
          message: `Transaction payment receiver does not match designated address ${RECEIVE_ADDRESS}.`,
          sessionId,
        },
      };
    }

    const microAlgosPaid = Number(payment.amount) || 0;
    if (microAlgosPaid < REQUIRED_MICRO_ALGOS) {
      console.warn(`❌ [AnalyzeMovement API] Amount mismatch: Expected >= ${REQUIRED_MICRO_ALGOS}, got ${microAlgosPaid}`);
      return {
        status: 402,
        body: {
          error: 'amount_mismatch',
          message: `Paid ${microAlgosPaid / 1000000} ALGO is less than required fee of ${REQUIRED_AMOUNT_ALGO} ALGO.`,
          sessionId,
        },
      };
    }
  }

  // ============================================================================
  // PHASE 3: Commit Verified Payment & Prevent Replay
  // ============================================================================
  console.log(`✅ [AnalyzeMovement API] Transaction ${txnId} verified on-chain! Block round: ${confirmedRound}`);

  if (isSupabaseConfigured) {
    try {
      await supabase
        .from('pending_payments')
        .update({ status: 'paid' })
        .eq('session_id', sessionId);

      await supabase
        .from('used_transactions')
        .insert({
          txn_id: txnId,
          session_id: sessionId,
        });
    } catch (e) {
      console.warn('Supabase write notice:', e);
    }
  } else {
    memoryUsedTransactions.add(txnId);
    const p = memoryPendingPayments.get(sessionId);
    if (p) {
      p.status = 'paid';
    }
  }

  // ============================================================================
  // PHASE 4: Execute Movement Analysis Engine & Return Telemetry Results
  // ============================================================================
  const analysisEngineResult = runMovementAnalysisEngine({
    exerciseType,
    targetAngle,
    reps,
    durationSeconds,
  });

  const fullResult: MovementAnalysisResult = {
    sessionId,
    txnId,
    ...analysisEngineResult,
  };

  return {
    status: 200,
    body: {
      success: true,
      sessionId,
      txnId,
      confirmedRound,
      analysis: fullResult,
    },
  };
}
