import React, { useState, useRef, useEffect } from 'react';
import { Box, IconButton, Tooltip } from '@mui/material';
import { VolumeUp as VolumeUpIcon } from '@mui/icons-material';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { appleSpring, motionDuration } from '../utils/motion';

interface AudioPlayerProps {
  audioFile: string;
  tooltipText?: string;
}

const AudioPlayer: React.FC<AudioPlayerProps> = ({ audioFile, tooltipText }) => {
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [audioContext, setAudioContext] = useState<AudioContext | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [animationFrameId, setAnimationFrameId] = useState<number | null>(null);
  const prefersReducedMotion = useReducedMotion();
  
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  
  // Initialize audio context
  useEffect(() => {
    return () => {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
      if (audioContext) {
        audioContext.close();
      }
    };
  }, [animationFrameId, audioContext]);
  
  const setupAudioContext = (): void => {
    // Create audio context if it doesn't exist
    if (!audioContext && audioRef.current) {
      const AudioContextCtor = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContextCtor) return;
      const newAudioContext = new AudioContextCtor();
      const newAnalyser = newAudioContext.createAnalyser();
      
      newAnalyser.fftSize = 256;
      newAnalyser.smoothingTimeConstant = 0.8;
      
      setAudioContext(newAudioContext);
      setAnalyser(newAnalyser);
      
      // Connect audio element to the audio context
      const source = newAudioContext.createMediaElementSource(audioRef.current);
      source.connect(newAnalyser);
      newAnalyser.connect(newAudioContext.destination);
    }
  };
  
  const visualize = (): void => {
    if (!analyser || !canvasRef.current) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    const width = canvas.width;
    const height = canvas.height;
    
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    
    const draw = (): void => {
      if (!isPlaying) return;
      
      setAnimationFrameId(requestAnimationFrame(draw));
      
      analyser.getByteFrequencyData(dataArray);
      
      ctx.clearRect(0, 0, width, height);
      
      // Draw audio visualization
      const barWidth = (width / bufferLength) * 2.5;
      let x = 0;
      
      for (let i = 0; i < bufferLength; i++) {
        const barHeight = dataArray[i] / 2;
        
        // Create gradient for bars
        const gradient = ctx.createLinearGradient(0, 0, 0, height);
        gradient.addColorStop(0, '#409cff');
        gradient.addColorStop(1, '#0071e3');
        
        ctx.fillStyle = gradient;
        ctx.fillRect(x, height - barHeight, barWidth, barHeight);
        
        x += barWidth + 1;
      }
    };
    
    draw();
  };
  
  const togglePlay = (): void => {
    if (!audioRef.current) return;
    
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
        setAnimationFrameId(null);
      }
    } else {
      setupAudioContext();
      audioRef.current.currentTime = 0;
      audioRef.current.play();
      setIsPlaying(true);
      visualize();
    }
  };
  
  const handleAudioEnded = (): void => {
    setIsPlaying(false);
    if (animationFrameId) {
      cancelAnimationFrame(animationFrameId);
      setAnimationFrameId(null);
    }
  };
  
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', position: 'relative' }}>
      <audio 
        ref={audioRef} 
        src={audioFile} 
        onEnded={handleAudioEnded}
        style={{ display: 'none' }}
      />
      
      <Tooltip title={tooltipText || "Play audio"}>
        <IconButton 
          onClick={togglePlay}
          color="inherit"
          sx={{ 
            position: 'relative',
            zIndex: 2,
            '&:hover': {
              backgroundColor: 'rgba(255, 255, 255, 0.2)'
            }
          }}
        >
          <motion.div
            animate={
              prefersReducedMotion || !isPlaying
                ? { scale: 1 }
                : { scale: [1, 1.12, 1] }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { repeat: isPlaying ? Infinity : 0, duration: 1.5 }
            }
          >
            <VolumeUpIcon />
          </motion.div>
        </IconButton>
      </Tooltip>
      
      <AnimatePresence>
        {isPlaying && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scaleX: 0.85 }}
            animate={{ opacity: 1, scaleX: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scaleX: 0.9 }}
            transition={prefersReducedMotion ? { duration: motionDuration.micro } : appleSpring.snappy}
            style={{ 
              position: 'absolute',
              left: '100%',
              width: 120,
              height: '40px',
              overflow: 'hidden',
              marginLeft: '8px',
              borderRadius: '20px',
              transformOrigin: 'left center',
            }}
          >
            <canvas 
              ref={canvasRef} 
              width={120} 
              height={40}
              style={{ 
                borderRadius: '20px',
                backgroundColor: 'rgba(255, 255, 255, 0.1)'
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </Box>
  );
};

export default AudioPlayer;
