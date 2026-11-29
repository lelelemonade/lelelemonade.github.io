import React, { useState, useEffect } from 'react';
import { 
  Box, 
  Typography, 
  Grid, 
  Card, 
  CardContent, 
  Divider,
  Container,
  Button
} from '@mui/material';
import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import HeroSection from '../components/HeroSection';
import ContactSection from '../components/ContactSection';
import AnimatedCard from '../components/AnimatedCard';
import SkillChip from '../components/SkillChip';
import { getBlogPosts, getNewsPosts, Post } from '../utils/markdownLoader';
import { fadeUp } from '../utils/motion';
import { 
  Code as CodeIcon, 
  Storage as StorageIcon,
  Engineering as EngineeringIcon,
  Layers as LayersIcon,
  SmartToy as SmartToyIcon,
  Bolt as BoltIcon
} from '@mui/icons-material';

const sectionTitleSx = {
  fontWeight: 700,
  letterSpacing: '-0.022em',
  mb: 1,
};

const HomePage: React.FC = () => {
  const [latestBlogs, setLatestBlogs] = useState<Post[]>([]);
  const [latestNews, setLatestNews] = useState<Post[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    async function fetchContent(): Promise<void> {
      try {
        const blogs = await getBlogPosts();
        const news = await getNewsPosts();
        
        setLatestBlogs(blogs.slice(0, 3));
        setLatestNews(news.slice(0, 3));
      } catch (error) {
        console.error('Error loading content:', error);
      } finally {
        setLoading(false);
      }
    }
    
    fetchContent();
  }, []);

  const skills: string[] = [
    'Java', 'Golang', 'Kotlin', 'Spring Boot', 'AWS', 'PostgreSQL', 
    'MySQL', 'Cassandra', 'Redis', 'Kubernetes', 'Docker', 'Kafka', 
    'RabbitMQ', 'Restful', 'gRPC', 'GraphQL', 'Prometheus', 'Grafana', 
    'Kibana', 'ShardingSphere', 'Junit', 'Github Action', 'JavaScript', 
    'React', 'Python', 'Rust', 'Linux', 'Agile'
  ];

  const aboutItems = [
    { icon: <CodeIcon />, text: 'Super experienced backend software engineer.' },
    { icon: <StorageIcon />, text: 'Manage large scale distributed systems and high performance application.' },
    { icon: <EngineeringIcon />, text: 'Know how to make things done, and know under the hood.' },
    { icon: <LayersIcon />, text: 'Flesh is body, beer is soul.' },
    { icon: <SmartToyIcon />, text: 'Interested in using AI product, but not figure out how AI works.' },
    { icon: <BoltIcon />, text: 'I do things first, without thinking consequences.' },
  ];

  const motionProps = (delay: number) =>
    prefersReducedMotion
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.2, delay } }
      : fadeUp(delay);

  return (
    <Box>
      <HeroSection />
      
      <Container maxWidth="lg" disableGutters>
        <Box sx={{ mb: 10 }}>
          <motion.div {...motionProps(0)}>
            <Typography variant="h3" component="h2" sx={sectionTitleSx}>
              About Me
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 4, maxWidth: 540 }}>
              A few things that tend to stay true.
            </Typography>
          </motion.div>
          
          <Grid container spacing={4}>
            <Grid size={{ xs: 12, md: 7 }}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                {aboutItems.map((item, index) => (
                  <motion.div key={item.text} {...motionProps(0.05 + index * 0.04)}>
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
                      <Box
                        sx={{
                          color: 'primary.main',
                          display: 'flex',
                          mt: 0.25,
                          opacity: 0.9,
                        }}
                      >
                        {item.icon}
                      </Box>
                      <Typography variant="body1" component="p" sx={{ color: 'text.primary' }}>
                        {item.text}
                      </Typography>
                    </Box>
                  </motion.div>
                ))}
              </Box>
            </Grid>
            
            <Grid size={{ xs: 12, md: 5 }}>
              <motion.div
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 24 }}
                animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
                transition={{ type: 'spring', bounce: 0, duration: 0.5, delay: 0.15 }}
              >
                <Box 
                  component="img"
                  src="/assets/images/coding.svg"
                  alt="Software Development Illustration"
                  sx={{ 
                    width: '100%', 
                    maxWidth: 400,
                    height: 'auto',
                    display: { xs: 'none', md: 'block' },
                    mx: 'auto',
                    opacity: 0.92,
                  }}
                />
              </motion.div>
            </Grid>
          </Grid>
          
          <Box sx={{ mt: 7 }}>
            <Typography variant="h6" component="h3" gutterBottom sx={{ mb: 2.5, fontWeight: 600 }}>
              My Skills
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
              {skills.map((skill, index) => (
                <motion.div
                  key={skill}
                  {...motionProps(0.02 + index * 0.015)}
                >
                  <SkillChip skill={skill} />
                </motion.div>
              ))}
            </Box>
          </Box>
        </Box>
        
        <Divider sx={{ my: 8 }} />
        
        <Box sx={{ mb: 10 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 4, gap: 2, flexWrap: 'wrap' }}>
            <Typography variant="h3" component="h2" sx={sectionTitleSx}>
              Latest Blogs
            </Typography>
            <Button 
              component={Link} 
              to="/blog" 
              variant="text"
              sx={{ fontWeight: 500 }}
            >
              View All
            </Button>
          </Box>
          
          {loading ? (
            <Typography color="text.secondary">Loading latest blogs...</Typography>
          ) : latestBlogs.length > 0 ? (
            <Grid container spacing={3}>
              {latestBlogs.map((post, index) => (
                <Grid size={{ xs: 12, sm: 6, md: 4 }} key={post.id}>
                  <AnimatedCard
                    title={post.title}
                    date={post.date}
                    excerpt={post.excerpt}
                    link={post.path}
                    delay={index}
                  />
                </Grid>
              ))}
            </Grid>
          ) : (
            <Card sx={{ p: 3, textAlign: 'center' }}>
              <CardContent>
                <Typography variant="body1" color="text.secondary">
                  No blog posts found. Add markdown files to the src/content/blogs directory to see them here.
                </Typography>
              </CardContent>
            </Card>
          )}
        </Box>
        
        <Divider sx={{ my: 8 }} />
        
        <Box sx={{ mb: 10 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 4, gap: 2, flexWrap: 'wrap' }}>
            <Typography variant="h3" component="h2" sx={sectionTitleSx}>
              Latest News
            </Typography>
            <Button 
              component={Link} 
              to="/news" 
              variant="text"
              sx={{ fontWeight: 500 }}
            >
              View All
            </Button>
          </Box>
          
          {loading ? (
            <Typography color="text.secondary">Loading latest news...</Typography>
          ) : latestNews.length > 0 ? (
            <Grid container spacing={3}>
              {latestNews.map((post, index) => (
                <Grid size={{ xs: 12, sm: 6, md: 4 }} key={post.id}>
                  <AnimatedCard
                    title={post.title}
                    date={post.date}
                    excerpt={post.excerpt}
                    link={post.path}
                    delay={index}
                  />
                </Grid>
              ))}
            </Grid>
          ) : (
            <Card sx={{ p: 3, textAlign: 'center' }}>
              <CardContent>
                <Typography variant="body1" color="text.secondary">
                  No news found. Add markdown files to the src/content/news directory to see them here.
                </Typography>
              </CardContent>
            </Card>
          )}
        </Box>
        
        <ContactSection />
        
      </Container>
    </Box>
  );
};

export default HomePage;
